import { ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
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

describe('Read-only SQL API (e2e)', () => {
  let app: INestApplication<App>;
  let client: PgConnectionClient;
  let cursorRows: unknown[][];
  let cursorError: Error | undefined;
  let query: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    cursorRows = [['Ada', 24, '1', '0']];
    cursorError = undefined;
    query = vi.fn(async () => ({ rows: [] }));
    client = {
      query: async <Row extends QueryResultRow>(
        text: string,
        values?: unknown[],
      ) => {
        await query(text, values);
        return { rows: [] as Row[] };
      },
      openCursor: vi.fn(() => ({
        read: vi.fn(async () => {
          if (cursorError) throw cursorError;
          const row = cursorRows.shift();
          return {
            rows: row ? [row] : [],
            fields: [
              'name',
              'internal_row_size',
              'internal_total_rows',
              'internal_oversized_rows',
            ].map((name) => ({ name })),
          };
        }),
        close: vi.fn(async () => undefined),
      })),
      cancelActiveQuery: vi.fn(),
      connect: vi.fn(async () => undefined),
      end: vi.fn(async () => undefined),
      onError: vi.fn(),
    };
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PgClientFactory)
      .useValue({ create: vi.fn(() => client) })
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

  it('requires an active connection before executing SQL', async () => {
    await request(app.getHttpServer())
      .post('/api/query')
      .send({ query: 'select 1' })
      .expect(503);
  });

  it('returns typed bounded rows and uses a read-only transaction', async () => {
    await request(app.getHttpServer())
      .post('/api/connections')
      .send(validConnection)
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/query')
      .send({ query: 'select name from customers' })
      .expect(201)
      .expect({
        columns: ['name'],
        rows: [['Ada']],
        rowCount: 1,
        truncated: false,
      });

    expect(query).toHaveBeenNthCalledWith(1, 'BEGIN READ ONLY', undefined);
    expect(query).toHaveBeenNthCalledWith(
      2,
      "SELECT set_config('statement_timeout', $1, true)",
      ['5000ms'],
    );
    expect(query).toHaveBeenLastCalledWith('COMMIT', undefined);
    expect(client.openCursor).toHaveBeenCalledWith(
      expect.stringContaining('LIMIT 501'),
    );
  });

  it('rejects writes and multiple statements before sending SQL to PostgreSQL', async () => {
    await request(app.getHttpServer())
      .post('/api/connections')
      .send(validConnection)
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/query')
      .send({ query: 'with removed as (delete from customers returning *) select * from removed' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/query')
      .send({ query: 'select 1; select 2' })
      .expect(400);

    expect(query).not.toHaveBeenCalled();
    expect(client.openCursor).not.toHaveBeenCalled();
  });

  it('translates permission failures without exposing driver details', async () => {
    await request(app.getHttpServer())
      .post('/api/connections')
      .send(validConnection)
      .expect(201);
    cursorError = Object.assign(new Error('private database details'), {
      code: '42501',
    });

    const response = await request(app.getHttpServer())
      .post('/api/query')
      .send({ query: 'select name from customers' })
      .expect(403);

    expect(response.body.message).toContain('does not have permission');
    expect(JSON.stringify(response.body)).not.toContain(
      'private database details',
    );
    expect(query).toHaveBeenLastCalledWith('ROLLBACK', undefined);
  });
});
