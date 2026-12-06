import { Injectable } from '@nestjs/common';
import { Client, type QueryResultRow } from 'pg';

export interface PgConnectionClient {
  query: <Row extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[],
  ) => Promise<{ rows: Row[] }>;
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
    return {
      query: async <Row extends QueryResultRow>(
        text: string,
        values?: unknown[],
      ) => {
        const result = await client.query<Row>(text, values);
        return { rows: result.rows };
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
