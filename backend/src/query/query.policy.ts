import {
  BadRequestException,
} from '@nestjs/common';
import {
  parse,
  toSql,
  type SelectStatement,
  type Statement,
} from 'pgsql-ast-parser';

const readOnlyStatementTypes = new Set([
  'select',
  'union',
  'union all',
  'with',
  'with recursive',
  'values',
]);

const statementTypes = new Set([
  ...readOnlyStatementTypes,
  'create table',
  'create sequence',
  'create index',
  'create extension',
  'commit',
  'insert',
  'update',
  'show',
  'prepare',
  'deallocate',
  'delete',
  'rollback',
  'tablespace',
  'create view',
  'create materialized view',
  'refresh materialized view',
  'alter table',
  'alter index',
  'alter sequence',
  'set global',
  'set timezone',
  'set names',
  'create enum',
  'create composite type',
  'alter enum',
  'truncate table',
  'drop table',
  'drop sequence',
  'drop index',
  'drop type',
  'drop trigger',
  'comment',
  'create schema',
  'raise',
  'create function',
  'drop function',
  'do',
  'begin',
  'start transaction',
]);

export function normalizeReadOnlySelect(sql: string): string {
  let statements: Statement[];
  try {
    statements = parse(sql);
  } catch {
    throw new BadRequestException(
      'The SQL could not be parsed. Check the syntax and try again.',
    );
  }

  if (statements.length !== 1) {
    throw new BadRequestException(
      'Run one read-only SELECT statement at a time.',
    );
  }

  const [statement] = statements;
  if (
    !statement ||
    !isSelectStatement(statement) ||
    containsUnsafeNode(statement)
  ) {
    throw new BadRequestException(
      'Only read-only SELECT queries are supported. Writes, DDL, transaction control, and row-locking clauses are denied.',
    );
  }

  return toSql.statement(statement);
}

function isSelectStatement(statement: Statement): statement is SelectStatement {
  return (
    statement.type === 'select' ||
    statement.type === 'union' ||
    statement.type === 'union all' ||
    statement.type === 'with' ||
    statement.type === 'with recursive'
  );
}

function containsUnsafeNode(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.some(containsUnsafeNode);
  }
  if (!isRecord(value)) return false;

  if (
    typeof value.type === 'string' &&
    ((statementTypes.has(value.type) &&
      !readOnlyStatementTypes.has(value.type)) ||
      value.type === 'parameter' ||
      (value.type === 'select' && (value.for !== undefined || value.skip !== undefined)))
  ) {
    return true;
  }

  return Object.values(value).some(containsUnsafeNode);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
