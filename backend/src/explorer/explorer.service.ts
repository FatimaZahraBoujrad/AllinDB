import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { QueryResultRow } from 'pg';
import { ConnectionsService } from '../connections/connections.service.js';
import type { PgConnectionClient } from '../connections/pg-client.factory.js';
import type {
  ColumnMetadata,
  ForeignKeyMetadata,
  IndexMetadata,
  SchemaSummary,
  TableMetadata,
  TableSummary,
} from './explorer.types.js';

type SchemaRow = QueryResultRow & { name: string };
type TableRow = QueryResultRow & { name: string; kind: string };
type TableIdentityRow = QueryResultRow & { present: number };
type ColumnRow = QueryResultRow & {
  name: string;
  dataType: string;
  nullable: boolean;
  defaultValue: string | null;
};
type IndexRow = QueryResultRow & {
  name: string;
  method: string;
  isPrimary: boolean;
  isUnique: boolean;
  columns: string[];
};
type ForeignKeyRow = QueryResultRow & {
  name: string;
  columns: string[];
  referencedSchema: string;
  referencedTable: string;
  referencedColumns: string[];
};

const schemasQuery = `
  SELECT n.nspname AS name
  FROM pg_catalog.pg_namespace AS n
  WHERE left(n.nspname, 3) <> 'pg_'
    AND n.nspname <> 'information_schema'
    AND has_schema_privilege(n.oid, 'USAGE')
  ORDER BY n.nspname
`;

const tablesQuery = `
  SELECT c.relname AS name, c.relkind AS kind
  FROM pg_catalog.pg_class AS c
  JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
  WHERE n.nspname = $1
    AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
  ORDER BY c.relname
`;

const tableIdentityQuery = `
  SELECT 1 AS present
  FROM pg_catalog.pg_class AS c
  JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
  WHERE n.nspname = $1
    AND c.relname = $2
    AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
`;

const columnsQuery = `
  SELECT a.attname AS name,
         pg_catalog.format_type(a.atttypid, a.atttypmod) AS "dataType",
         NOT a.attnotnull AS nullable,
         pg_catalog.pg_get_expr(d.adbin, d.adrelid) AS "defaultValue"
  FROM pg_catalog.pg_attribute AS a
  JOIN pg_catalog.pg_class AS c ON c.oid = a.attrelid
  JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
  LEFT JOIN pg_catalog.pg_attrdef AS d
    ON d.adrelid = a.attrelid AND d.adnum = a.attnum
  WHERE n.nspname = $1
    AND c.relname = $2
    AND a.attnum > 0
    AND NOT a.attisdropped
  ORDER BY a.attnum
`;

const indexesQuery = `
  SELECT index_class.relname AS name,
         access_method.amname AS method,
         index_info.indisprimary AS "isPrimary",
         index_info.indisunique AS "isUnique",
         ARRAY(
           SELECT COALESCE(
             attribute.attname,
             pg_catalog.pg_get_indexdef(
               index_info.indexrelid,
               key.ordinal::integer,
               true
             )
           )
           FROM unnest(index_info.indkey) WITH ORDINALITY AS key(attnum, ordinal)
           LEFT JOIN pg_catalog.pg_attribute AS attribute
             ON attribute.attrelid = index_info.indrelid
            AND attribute.attnum = key.attnum
           WHERE key.ordinal <= index_info.indnkeyatts
           ORDER BY key.ordinal
         )::text[] AS columns
  FROM pg_catalog.pg_index AS index_info
  JOIN pg_catalog.pg_class AS table_class ON table_class.oid = index_info.indrelid
  JOIN pg_catalog.pg_namespace AS n ON n.oid = table_class.relnamespace
  JOIN pg_catalog.pg_class AS index_class ON index_class.oid = index_info.indexrelid
  JOIN pg_catalog.pg_am AS access_method ON access_method.oid = index_class.relam
  WHERE n.nspname = $1
    AND table_class.relname = $2
  ORDER BY index_class.relname
`;

const foreignKeysQuery = `
  SELECT constraint_info.conname AS name,
         ARRAY(
           SELECT source_attribute.attname
           FROM unnest(constraint_info.conkey) WITH ORDINALITY AS key(attnum, ordinal)
           JOIN pg_catalog.pg_attribute AS source_attribute
             ON source_attribute.attrelid = constraint_info.conrelid
            AND source_attribute.attnum = key.attnum
           ORDER BY key.ordinal
         )::text[] AS columns,
         target_namespace.nspname AS "referencedSchema",
         target_class.relname AS "referencedTable",
         ARRAY(
           SELECT target_attribute.attname
           FROM unnest(constraint_info.confkey) WITH ORDINALITY AS key(attnum, ordinal)
           JOIN pg_catalog.pg_attribute AS target_attribute
             ON target_attribute.attrelid = constraint_info.confrelid
            AND target_attribute.attnum = key.attnum
           ORDER BY key.ordinal
         )::text[] AS "referencedColumns"
  FROM pg_catalog.pg_constraint AS constraint_info
  JOIN pg_catalog.pg_class AS source_class ON source_class.oid = constraint_info.conrelid
  JOIN pg_catalog.pg_namespace AS source_namespace
    ON source_namespace.oid = source_class.relnamespace
  JOIN pg_catalog.pg_class AS target_class ON target_class.oid = constraint_info.confrelid
  JOIN pg_catalog.pg_namespace AS target_namespace
    ON target_namespace.oid = target_class.relnamespace
  WHERE constraint_info.contype = 'f'
    AND source_namespace.nspname = $1
    AND source_class.relname = $2
  ORDER BY constraint_info.conname
`;

const tableTypes: Record<string, TableSummary['type']> = {
  r: 'table',
  p: 'partitioned table',
  v: 'view',
  m: 'materialized view',
  f: 'foreign table',
};

@Injectable()
export class ExplorerService {
  constructor(private readonly connectionsService: ConnectionsService) {}

  async getSchemas(): Promise<SchemaSummary[]> {
    return this.connectionsService.withActiveClient(async (client) => {
      const rows = await this.query<SchemaRow>(client, schemasQuery);
      return rows.map(({ name }) => ({ name }));
    });
  }

  async getTables(schemaName: string): Promise<TableSummary[]> {
    validateIdentifier(schemaName);
    return this.connectionsService.withActiveClient(async (client) => {
      await this.requireVisibleSchema(client, schemaName);
      const rows = await this.query<TableRow>(client, tablesQuery, [
        schemaName,
      ]);

      return rows.map(({ name, kind }) => {
        const type = tableTypes[kind];
        if (!type) {
          throw new ServiceUnavailableException(
            'PostgreSQL returned unsupported table metadata.',
          );
        }
        return { name, type };
      });
    });
  }

  async getTable(
    schemaName: string,
    tableName: string,
  ): Promise<TableMetadata> {
    validateIdentifier(schemaName);
    validateIdentifier(tableName);
    return this.connectionsService.withActiveClient(async (client) => {
      await this.requireVisibleSchema(client, schemaName);
      const [table] = await this.query<TableIdentityRow>(
        client,
        tableIdentityQuery,
        [schemaName, tableName],
      );
      if (!table) {
        throw new NotFoundException('The table is not visible in this schema.');
      }

      const columns = await this.query<ColumnRow>(client, columnsQuery, [
        schemaName,
        tableName,
      ]);
      const indexes = await this.query<IndexRow>(client, indexesQuery, [
        schemaName,
        tableName,
      ]);
      const foreignKeys = await this.query<ForeignKeyRow>(
        client,
        foreignKeysQuery,
        [schemaName, tableName],
      );

      return {
        schema: schemaName,
        name: tableName,
        columns: columns.map(
          ({ name, dataType, nullable, defaultValue }): ColumnMetadata => ({
            name,
            dataType,
            nullable,
            defaultValue,
          }),
        ),
        indexes: indexes.map(
          ({
            name,
            method,
            isPrimary,
            isUnique,
            columns: indexColumns,
          }): IndexMetadata => ({
            name,
            method,
            isPrimary,
            isUnique,
            columns: indexColumns,
          }),
        ),
        foreignKeys: foreignKeys.map(
          ({
            name,
            columns: sourceColumns,
            referencedSchema,
            referencedTable,
            referencedColumns,
          }): ForeignKeyMetadata => ({
            name,
            columns: sourceColumns,
            referencedSchema,
            referencedTable,
            referencedColumns,
          }),
        ),
      };
    });
  }

  private async requireVisibleSchema(
    client: PgConnectionClient,
    schemaName: string,
  ): Promise<void> {
    const schemas = await this.query<SchemaRow>(client, schemasQuery);
    if (!schemas.some((schema) => schema.name === schemaName)) {
      throw new NotFoundException('The schema is not visible to this role.');
    }
  }

  private async query<Row extends QueryResultRow>(
    client: PgConnectionClient,
    text: string,
    values: unknown[] = [],
  ): Promise<Row[]> {
    try {
      const result = await client.query<Row>(text, values);
      return result.rows;
    } catch (error) {
      const code = getErrorCode(error);
      if (code === '42501') {
        throw new ForbiddenException(
          'The PostgreSQL role does not have permission to browse this metadata.',
        );
      }
      throw new ServiceUnavailableException(
        'Could not read PostgreSQL metadata. Verify the connection and role permissions.',
      );
    }
  }
}

function validateIdentifier(identifier: string): void {
  if (!identifier || Buffer.byteLength(identifier, 'utf8') > 63) {
    throw new BadRequestException(
      'Schema and table names must be between 1 and 63 bytes.',
    );
  }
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
