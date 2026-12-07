import {
  BadRequestException,
  ForbiddenException,
  GatewayTimeoutException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConnectionsService } from '../connections/connections.service.js';
import type { PgConnectionClient } from '../connections/pg-client.factory.js';
import { QueryService } from './query.service.js';

const connection = {
  host: '127.0.0.1',
  port: 54329,
  database: 'allindb_demo',
  username: 'allindb_readonly',
  password: 'sample-secret',
  sslMode: 'disable' as const,
};

describe('QueryService', () => {
  let client: PgConnectionClient;
  let read: ReturnType<typeof vi.fn>;
  let query: ReturnType<typeof vi.fn>;
  let service: QueryService;

  beforeEach(async () => {
    read = vi.fn(async () => ({
      rows: [],
      fields: ['name', 'row_size', 'total_rows', 'oversized_rows'].map(
        (name) => ({ name }),
      ),
    }));
    const cursor = { read, close: vi.fn(async () => undefined) };
    query = vi.fn(async () => ({ rows: [] }));
    client = {
      query,
      openCursor: vi.fn(() => cursor),
      cancelActiveQuery: vi.fn(),
      connect: vi.fn(async () => undefined),
      end: vi.fn(async () => undefined),
      onError: vi.fn(),
    };
    const connectionsService = new ConnectionsService({
      create: vi.fn(() => client),
    });
    await connectionsService.createSession(connection);
    service = new QueryService(connectionsService);
  });

  it('runs a bounded SELECT in a read-only transaction', async () => {
    read
      .mockResolvedValueOnce({
        rows: [['Ada', 24, '1', '0']],
        fields: ['name', 'row_size', 'total_rows', 'oversized_rows'].map(
          (name) => ({ name }),
        ),
      })
      .mockResolvedValueOnce({
        rows: [],
        fields: ['name', 'row_size', 'total_rows', 'oversized_rows'].map(
          (name) => ({ name }),
        ),
      });

    await expect(
      service.execute('select name from customers', new AbortController().signal),
    ).resolves.toEqual({
      columns: ['name'],
      rows: [['Ada']],
      rowCount: 1,
      truncated: false,
    });

    expect(query).toHaveBeenNthCalledWith(1, 'BEGIN READ ONLY');
    expect(query).toHaveBeenNthCalledWith(
      2,
      "SELECT set_config('statement_timeout', $1, true)",
      ['5000ms'],
    );
    expect(query).toHaveBeenNthCalledWith(3, 'COMMIT');
    expect(client.openCursor).toHaveBeenCalledWith(
      expect.stringContaining('row_to_json'),
    );
  });

  it('rejects forbidden SQL before touching the database', async () => {
    await expect(
      service.execute('delete from customers', new AbortController().signal),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(query).not.toHaveBeenCalled();
    expect(client.openCursor).not.toHaveBeenCalled();
  });

  it('caps returned rows and reports the full database row count', async () => {
    read.mockImplementation(async () => ({
      rows: [['customer', 8, '501', '0']],
      fields: ['name', 'row_size', 'total_rows', 'oversized_rows'].map(
        (name) => ({ name }),
      ),
    }));

    const result = await service.execute(
      'select name from customers',
      new AbortController().signal,
    );

    expect(result.rows).toHaveLength(500);
    expect(result.rowCount).toBe(501);
    expect(result.truncated).toBe(true);
  });

  it('reports oversized rows as truncated without returning their values', async () => {
    read.mockResolvedValueOnce({
      rows: [[null, null, '1', '1']],
      fields: ['name', 'row_size', 'total_rows', 'oversized_rows'].map(
        (name) => ({ name }),
      ),
    });

    await expect(
      service.execute('select name from customers', new AbortController().signal),
    ).resolves.toEqual({
      columns: ['name'],
      rows: [],
      rowCount: 1,
      truncated: true,
    });
  });

  it('rolls back after a permission error without exposing database details', async () => {
    read.mockRejectedValue(
      Object.assign(new Error('private database details'), { code: '42501' }),
    );

    await expect(
      service.execute('select name from customers', new AbortController().signal),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(query).toHaveBeenLastCalledWith('ROLLBACK');
  });

  it('translates PostgreSQL statement timeouts safely', async () => {
    read.mockRejectedValue(
      Object.assign(new Error('private timeout details'), { code: '57014' }),
    );

    await expect(
      service.execute('select pg_sleep(10)', new AbortController().signal),
    ).rejects.toBeInstanceOf(GatewayTimeoutException);

    expect(query).toHaveBeenLastCalledWith('ROLLBACK');
  });

  it('reports rollback failures without exposing driver details', async () => {
    read.mockRejectedValue(
      Object.assign(new Error('private query details'), { code: '42501' }),
    );
    query.mockImplementation(async (text: string) => {
      if (text === 'ROLLBACK') throw new Error('private rollback details');
      return { rows: [] };
    });

    let caught: unknown;
    await service
      .execute('select name from customers', new AbortController().signal)
      .catch((error: unknown) => {
        caught = error;
      });

    expect(caught).toBeInstanceOf(ServiceUnavailableException);
    if (caught instanceof ServiceUnavailableException) {
      expect(JSON.stringify(caught.getResponse())).not.toContain(
        'private rollback details',
      );
    }
  });

  it('cancels the active query when the request is aborted', async () => {
    const controller = new AbortController();
    read.mockImplementation(async () => {
      controller.abort();
      throw Object.assign(new Error('private cancellation detail'), {
        code: '57014',
      });
    });

    await expect(
      service.execute('select pg_sleep(10)', controller.signal),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);

    expect(client.cancelActiveQuery).toHaveBeenCalledOnce();
    expect(query).toHaveBeenLastCalledWith('ROLLBACK');
  });
});
