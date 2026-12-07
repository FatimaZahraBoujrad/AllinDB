import { ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { QueryResultRow } from 'pg';
import { AppModule } from '../src/app.module.js';
import {
  PgClientFactory,
  type PgConnectionClient,
} from '../src/connections/pg-client.factory.js';

const validConnection = {
  host: '127.0.0.1',
  port: 54329,
  database: 'allindb_demo',
  username: 'allindb_readonly',
  password: 'sample-secret',
  sslMode: 'disable',
};

describe('Database explorer API (e2e)', () => {
  let app: INestApplication<App>;
  let query: ReturnType<typeof vi.fn>;
  let denyMetadata: boolean;
  let emptyTables: boolean;

  beforeEach(async () => {
    denyMetadata = false;
    emptyTables = false;
    query = vi.fn(async (text: string) => {
      if (denyMetadata) {
        throw Object.assign(new Error('private database details'), {
          code: '42501',
        });
      }

      if (text.includes('SELECT c.relname AS name')) {
        if (emptyTables) return { rows: [] };
        return { rows: [{ name: 'sample_customers', kind: 'r' }] };
      }
      if (text.includes('SELECT c.oid::text AS oid')) {
        return { rows: [{ oid: '123' }] };
      }
      if (text.includes('SELECT a.attname AS name')) {
        return {
          rows: [
            {
              name: 'id',
              dataType: 'integer',
              nullable: false,
              defaultValue: "nextval('sample_customers_id_seq'::regclass)",
            },
          ],
        };
      }
      if (text.includes('pg_catalog.pg_index AS index_info')) {
        return {
          rows: [
            {
              name: 'sample_customers_pkey',
              method: 'btree',
              isPrimary: true,
              isUnique: true,
              columns: ['id'],
            },
          ],
        };
      }
      if (text.includes('pg_catalog.pg_constraint AS constraint_info')) {
        return {
          rows: [
            {
              name: 'sample_customers_account_id_fkey',
              columns: ['account_id'],
              referencedSchema: 'public',
              referencedTable: 'accounts',
              referencedColumns: ['id'],
            },
          ],
        };
      }
      if (text.includes('pg_catalog.pg_namespace AS n')) {
        return { rows: [{ name: 'public' }] };
      }
      return { rows: [] };
    });

    const client: PgConnectionClient = {
      query: async <Row extends QueryResultRow>(
        text: string,
        values?: unknown[],
      ) => {
        const result = await query(text, values);
        return { rows: result.rows as Row[] };
      },
      openCursor: vi.fn(() => ({
        read: vi.fn(async () => ({ rows: [], fields: [] })),
        close: vi.fn(async () => undefined),
      })),
      cancelActiveQuery: vi.fn(),
      connect: vi.fn(async () => undefined),
      end: vi.fn(async () => undefined),
      onError: vi.fn(),
    };
    const factory = { create: vi.fn(() => client) };
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PgClientFactory)
      .useValue(factory)
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('requires an active connection before reading metadata', async () => {
    await request(app.getHttpServer())
      .get('/api/schemas')
      .expect(503)
      .expect({
        statusCode: 503,
        error: 'Service Unavailable',
        message:
          'Connect to a PostgreSQL database before browsing or running queries.',
      });
  });

  it('lists schemas, tables, columns, indexes, and foreign keys', async () => {
    await request(app.getHttpServer())
      .post('/api/connections')
      .send(validConnection)
      .expect(201);

    await request(app.getHttpServer())
      .get('/api/schemas')
      .expect(200)
      .expect([{ name: 'public' }]);

    await request(app.getHttpServer())
      .get('/api/schemas/public/tables')
      .expect(200)
      .expect([{ name: 'sample_customers', type: 'table' }]);

    await request(app.getHttpServer())
      .get('/api/schemas/public/tables/sample_customers')
      .expect(200)
      .expect({
        schema: 'public',
        name: 'sample_customers',
        columns: [
          {
            name: 'id',
            dataType: 'integer',
            nullable: false,
            defaultValue: "nextval('sample_customers_id_seq'::regclass)",
          },
        ],
        indexes: [
          {
            name: 'sample_customers_pkey',
            method: 'btree',
            isPrimary: true,
            isUnique: true,
            columns: ['id'],
          },
        ],
        foreignKeys: [
          {
            name: 'sample_customers_account_id_fkey',
            columns: ['account_id'],
            referencedSchema: 'public',
            referencedTable: 'accounts',
            referencedColumns: ['id'],
          },
        ],
      });

    const indexQuery = query.mock.calls.find(
      ([text]) =>
        typeof text === 'string' &&
        text.includes('pg_catalog.pg_index AS index_info'),
    );
    expect(indexQuery?.[0]).toContain(')::text[] AS columns');

    const foreignKeyQuery = query.mock.calls.find(
      ([text]) =>
        typeof text === 'string' &&
        text.includes('pg_catalog.pg_constraint AS constraint_info'),
    );
    expect(foreignKeyQuery?.[0]).toContain(')::text[] AS columns');
    expect(foreignKeyQuery?.[0]).toContain(
      ')::text[] AS "referencedColumns"',
    );

    const parameterizedQuery = query.mock.calls.find(
      ([text]) =>
        typeof text === 'string' && text.includes('n.nspname = $1'),
    );
    expect(parameterizedQuery?.[1]).toEqual(['public']);
  });

  it('returns an empty schema list when the role has no visible schemas', async () => {
    query.mockImplementation(async (text: string) => {
      if (text.includes('pg_namespace')) return { rows: [] };
      return { rows: [] };
    });
    await request(app.getHttpServer())
      .post('/api/connections')
      .send(validConnection)
      .expect(201);

    await request(app.getHttpServer())
      .get('/api/schemas')
      .expect(200)
      .expect([]);
  });

  it('returns an empty table list for a visible schema with no tables', async () => {
    await request(app.getHttpServer())
      .post('/api/connections')
      .send(validConnection)
      .expect(201);
    emptyTables = true;

    await request(app.getHttpServer())
      .get('/api/schemas/public/tables')
      .expect(200)
      .expect([]);
  });

  it('translates metadata permission failures without exposing driver details', async () => {
    await request(app.getHttpServer())
      .post('/api/connections')
      .send(validConnection)
      .expect(201);
    denyMetadata = true;

    const response = await request(app.getHttpServer())
      .get('/api/schemas')
      .expect(403);

    expect(response.body.message).toContain('does not have permission');
    expect(JSON.stringify(response.body)).not.toContain(
      'private database details',
    );
  });

  it('rejects unknown schemas and never interpolates schema names into SQL', async () => {
    await request(app.getHttpServer())
      .post('/api/connections')
      .send(validConnection)
      .expect(201);

    await request(app.getHttpServer())
      .get('/api/schemas/unknown%27%3B%20SELECT%201/tables')
      .expect(404);

    expect(query.mock.calls.every(([text]) => !String(text).includes('unknown'))).toBe(
      true,
    );
  });
});
