import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { normalizeReadOnlySelect } from './query.policy.js';

describe('normalizeReadOnlySelect', () => {
  it('accepts a single SELECT and a read-only CTE', () => {
    expect(normalizeReadOnlySelect('select id from customers')).toContain(
      'SELECT',
    );
    expect(
      normalizeReadOnlySelect(
        'with recent as (select id from customers) select id from recent',
      ),
    ).toContain('WITH');
  });

  it.each([
    'update customers set name = \'changed\'',
    'select 1; select 2',
    'with removed as (delete from customers returning *) select * from removed',
    'select * from customers for update',
    'select $1',
  ])('rejects disallowed SQL: %s', (sql) => {
    expect(() => normalizeReadOnlySelect(sql)).toThrow(BadRequestException);
  });

  it('rejects parser errors without including SQL text', () => {
    const secretText = "select 'private";
    let caught: unknown;

    try {
      normalizeReadOnlySelect(secretText);
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(BadRequestException);
    if (caught instanceof BadRequestException) {
      expect(JSON.stringify(caught.getResponse())).not.toContain(secretText);
    }
  });
});
