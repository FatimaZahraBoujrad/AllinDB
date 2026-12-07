import {
  BadRequestException,
  ForbiddenException,
  GatewayTimeoutException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ConnectionsService } from '../connections/connections.service.js';
import type {
  PgConnectionClient,
  PgQueryCursor,
} from '../connections/pg-client.factory.js';
import { normalizeReadOnlySelect } from './query.policy.js';

const STATEMENT_TIMEOUT_MILLISECONDS = 5000;
const MAX_ROWS = 500;
const MAX_ROW_BYTES = 1_000_000;
const MAX_RESULT_BYTES = 1_000_000;

export type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonValue[]
  | { [key: string]: JsonValue };

export type QueryExecutionResult = {
  columns: string[];
  rows: JsonValue[][];
  rowCount: number;
  truncated: boolean;
};

@Injectable()
export class QueryService {
  constructor(private readonly connectionsService: ConnectionsService) {}

  async execute(
    sql: string,
    signal: AbortSignal,
  ): Promise<QueryExecutionResult> {
    const normalizedSql = normalizeReadOnlySelect(sql);
    if (signal.aborted) {
      throw new ServiceUnavailableException(
        'The query was canceled before it started.',
      );
    }

    return this.connectionsService.withActiveClient((client) =>
      this.executeOnClient(client, normalizedSql, signal),
    );
  }

  private async executeOnClient(
    client: PgConnectionClient,
    sql: string,
    signal: AbortSignal,
  ): Promise<QueryExecutionResult> {
    let transactionStarted = false;
    const cancelQuery = () => client.cancelActiveQuery();
    signal.addEventListener('abort', cancelQuery, { once: true });

    try {
      await client.query('BEGIN READ ONLY');
      transactionStarted = true;
      await client.query("SELECT set_config('statement_timeout', $1, true)", [
        `${STATEMENT_TIMEOUT_MILLISECONDS}ms`,
      ]);

      if (signal.aborted) {
        throw new ServiceUnavailableException(
          'The query was canceled before it started.',
        );
      }

      const { result, cursor } = await this.readBoundedResult(
        client,
        sql,
        signal,
      );
      await cursor.close();
      await client.query('COMMIT');
      transactionStarted = false;
      return result;
    } catch (error) {
      if (transactionStarted) {
        try {
          await client.query('ROLLBACK');
        } catch {
          throw new ServiceUnavailableException(
            'The query failed and its transaction could not be rolled back. Disconnect and reconnect before running another query.',
          );
        }
      }
      if (signal.aborted) {
        throw new ServiceUnavailableException('The query was canceled.');
      }
      throw translateQueryError(error);
    } finally {
      signal.removeEventListener('abort', cancelQuery);
    }
  }

  private async readBoundedResult(
    client: PgConnectionClient,
    sql: string,
    signal: AbortSignal,
  ): Promise<{ result: QueryExecutionResult; cursor: PgQueryCursor }> {
    const id = randomUUID().replaceAll('-', '');
    const source = `allindb_${id}_source`;
    const sized = `allindb_${id}_sized`;
    const stats = `allindb_${id}_stats`;
    const bounded = `allindb_${id}_bounded`;
    const rowBytes = `allindb_${id}_row_bytes`;
    const totalRows = `allindb_${id}_total_rows`;
    const oversizedRows = `allindb_${id}_oversized_rows`;
    const cursor = client.openCursor(`
      WITH "${source}" AS MATERIALIZED (${sql}),
      "${sized}" AS MATERIALIZED (
        SELECT "${source}".*,
               octet_length(row_to_json("${source}")::text) AS "${rowBytes}"
        FROM "${source}"
      ),
      "${stats}" AS (
        SELECT count(*) AS "${totalRows}",
               count(*) FILTER (WHERE "${rowBytes}" > ${MAX_ROW_BYTES})
                 AS "${oversizedRows}"
        FROM "${sized}"
      )
      SELECT "${bounded}".*,
             "${stats}"."${totalRows}",
             "${stats}"."${oversizedRows}"
      FROM "${stats}"
      LEFT JOIN LATERAL (
        SELECT * FROM "${sized}"
        WHERE "${rowBytes}" <= ${MAX_ROW_BYTES}
        LIMIT ${MAX_ROWS + 1}
      ) AS "${bounded}" ON TRUE
    `);

    try {
      const firstBatch = await cursor.read(1);
      const helperColumnCount = 3;
      if (firstBatch.fields.length < helperColumnCount) {
        throw new ServiceUnavailableException(
          'PostgreSQL returned an invalid query result.',
        );
      }
      const columnCount = firstBatch.fields.length - helperColumnCount;
      const columns = firstBatch.fields
        .slice(0, columnCount)
        .map(({ name }) => name);
      const rows: JsonValue[][] = [];
      let totalRowBytes = 0;
      let rowCount = 0;
      let truncated = false;
      let exhausted = false;
      let batch = firstBatch;

      while (true) {
        for (const row of batch.rows) {
          if (row.length !== columnCount + helperColumnCount) {
            throw new ServiceUnavailableException(
              'PostgreSQL returned an invalid query result.',
            );
          }

          rowCount = parseCount(row[columnCount + 1]);
          const rowBytesValue = row[columnCount];
          if (rowBytesValue === null) {
            exhausted = true;
            break;
          }

          if (rows.length >= MAX_ROWS) {
            truncated = true;
            break;
          }

          const safeRow = normalizeRow(row.slice(0, columnCount));
          const serializedRow = JSON.stringify(safeRow);
          const rowByteLength = Buffer.byteLength(serializedRow, 'utf8');
          if (totalRowBytes + rowByteLength > MAX_RESULT_BYTES) {
            truncated = true;
            break;
          }

          rows.push(safeRow);
          totalRowBytes += rowByteLength;
        }

        if (
          truncated ||
          exhausted ||
          batch.rows.length === 0 ||
          signal.aborted
        ) {
          break;
        }
        batch = await cursor.read(1);
        if (batch.rows.length === 0) break;
      }

      if (signal.aborted) {
        client.cancelActiveQuery();
        throw new ServiceUnavailableException('The query was canceled.');
      }

      return {
        result: {
          columns,
          rows,
          rowCount,
          truncated: truncated || rowCount > rows.length,
        },
        cursor,
      };
    } catch (error) {
      await cursor.close();
      throw error;
    }
  }
}

function normalizeRow(values: unknown[]): JsonValue[] {
  let serialized: string | undefined;
  try {
    serialized = JSON.stringify(values);
  } catch {
    throw new ServiceUnavailableException(
      'PostgreSQL returned a value that could not be encoded safely.',
    );
  }
  if (serialized === undefined) {
    throw new ServiceUnavailableException(
      'PostgreSQL returned a value that could not be encoded safely.',
    );
  }

  let value: unknown;
  try {
    value = JSON.parse(serialized);
  } catch {
    throw new ServiceUnavailableException(
      'PostgreSQL returned a value that could not be encoded safely.',
    );
  }
  if (!Array.isArray(value) || !value.every(isJsonValue)) {
    throw new ServiceUnavailableException(
      'PostgreSQL returned a value that could not be encoded safely.',
    );
  }
  return value;
}

function isJsonValue(value: unknown): value is JsonValue {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  ) {
    return true;
  }
  if (Array.isArray(value)) return value.every(isJsonValue);
  if (typeof value !== 'object') return false;
  return Object.values(value).every(isJsonValue);
}

function parseCount(value: unknown): number {
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new ServiceUnavailableException(
        'PostgreSQL returned invalid row-count metadata.',
      );
    }
    return value;
  }
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    throw new ServiceUnavailableException(
      'PostgreSQL returned invalid row-count metadata.',
    );
  }
  const parsed = BigInt(value);
  if (parsed > BigInt(Number.MAX_SAFE_INTEGER)) {
    return Number.MAX_SAFE_INTEGER;
  }
  return Number(parsed);
}

function translateQueryError(error: unknown): Error {
  const code = getErrorCode(error);
  if (code === '42501') {
    return new ForbiddenException(
      'The PostgreSQL role does not have permission to run this query.',
    );
  }
  if (code === '57014') {
    return new GatewayTimeoutException(
      'The query exceeded the 5-second execution limit.',
    );
  }
  if (code === '42P01') {
    return new BadRequestException(
      'The query references a table or view that does not exist or is not visible.',
    );
  }
  if (code === '42703') {
    return new BadRequestException(
      'The query references a column that does not exist.',
    );
  }
  return new ServiceUnavailableException(
    'PostgreSQL could not run the query. Check its syntax, object names, and role permissions.',
  );
}

function getErrorCode(error: unknown): string | undefined {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
  ) {
    return error.code;
  }
  return undefined;
}
