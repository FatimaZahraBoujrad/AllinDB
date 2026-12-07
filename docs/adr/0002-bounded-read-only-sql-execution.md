# ADR 0002: Bounded read-only SQL execution

- **Status:** Accepted
- **Date:** 2026-12-06
- **Decision owners:** Project owner

## Context

Milestone 4 adds user-authored SQL to a workspace whose PostgreSQL connection is a single in-memory `pg` client. The API must reject write and DDL statements, enforce server-side time and result bounds, support cancellation, and avoid interleaving explorer queries inside a transaction.

## Decision

Accept exactly one parsed SELECT tree using `pgsql-ast-parser`, reject nested write/DDL/transaction statements, row-locking clauses, and parameter placeholders, and re-serialize the accepted AST before execution. Execute it in a read-only transaction with a 5-second `statement_timeout`. Use `pg-cursor` and PostgreSQL-side row-size filtering to return at most 500 rows and 1 MB of result data. Serialize every query and explorer operation on the active client. Cancel the in-flight node-postgres query when the HTTP response is aborted.

## Consequences

- Database transaction mode and the configured least-privilege role enforce safety; AST validation is defense-in-depth.
- Cursor reads bound application memory and prevent oversized individual rows from being returned; server timeouts bound expensive queries.
- Parser-unsupported syntax and SQL bind parameters fail closed and are not supported by this milestone.
- A read-only transaction does not prevent all external side effects from privileged functions or extensions; database permissions remain essential.
- Query cancellation uses node-postgres 8 cancellation support and must be revalidated before upgrading the major driver version.
- The result API reports columns, rows, total row count, and truncation without persisting user data.

## Revisit when

- Bind parameters, additional PostgreSQL syntax, saved queries, or a different result transport are required.
- The `pg` dependency is upgraded to major version 9 or later.
- A hosted deployment or stronger isolation boundary is introduced.
