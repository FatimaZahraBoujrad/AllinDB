import { Injectable } from '@nestjs/common';
import Cursor from 'pg-cursor';
import { Client, Query, type QueryResultRow } from 'pg';

export type PgQueryCursor = {
  read: (rowCount: number) => Promise<{
    rows: unknown[][];
    fields: { name: string }[];
  }>;
  close: () => Promise<void>;
};

export interface PgConnectionClient {
  query: <Row extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[],
  ) => Promise<{ rows: Row[] }>;
  openCursor: (text: string) => PgQueryCursor;
  cancelActiveQuery: () => void;
  connect: () => Promise<void>;
  end: () => Promise<void>;
  onError: (listener: (error: Error) => void) => void;
}

export type PgClientOptions = {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  connectionTimeoutMillis: number;
  application_name: string;
  ssl: boolean;
};

@Injectable()
export class PgClientFactory {
  create(options: PgClientOptions): PgConnectionClient {
    const client = new Client(options);
    let activeQuery: Query | Cursor | undefined;

    function runQuery<Row extends QueryResultRow>(
      text: string,
      values: unknown[] = [],
    ): Promise<Row[]> {
      const query = new Query<Row>({ text, values });
      activeQuery = query;

      return new Promise<Row[]>((resolve, reject) => {
        query.once('end', (result) => resolve(result.rows));
        query.once('error', reject);
        client.query(query);
      }).finally(() => {
        if (activeQuery === query) activeQuery = undefined;
      });
    }

    return {
      query: async <Row extends QueryResultRow>(text: string, values?: unknown[]) => ({
        rows: await runQuery<Row>(text, values),
      }),
      openCursor: (text: string) => {
        const cursor = new Cursor(text, [], { rowMode: 'array' });
        activeQuery = cursor;
        client.query(cursor);
        let closed = false;

        return {
          read: (rowCount: number) =>
            new Promise<{
              rows: unknown[][];
              fields: { name: string }[];
            }>((resolve, reject) => {
              cursor.read(
                rowCount,
                (
                  error: Error | undefined,
                  rows: unknown[][],
                  result?: { fields: { name: string }[] },
                ) => {
                  if (error) {
                    reject(error);
                    return;
                  }
                  if (!result) {
                    reject(new Error('PostgreSQL returned no cursor metadata.'));
                    return;
                  }
                  if (rows.length < rowCount) activeQuery = undefined;
                  resolve({ rows, fields: result.fields });
                },
              );
            }),
          close: async () => {
            if (closed) return;
            closed = true;
            try {
              if (cursor.state !== 'error') await cursor.close();
            } finally {
              if (activeQuery === cursor) activeQuery = undefined;
            }
          },
        };
      },
      cancelActiveQuery: () => {
        if (activeQuery) {
          const cancelClient = new Client({
            host: options.host,
            port: options.port,
          });
          (
            cancelClient as Client & {
              cancel: (target: Client, query: Query | Cursor) => void;
            }
          ).cancel(client, activeQuery);
        }
      },
      connect: async () => {
        await client.connect();
      },
      end: () => client.end(),
      onError: (listener) => {
        client.on('error', listener);
      },
    };
  }
}
