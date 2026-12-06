# Milestone: Database explorer

**Status:** Complete  
**Owner:** AllinDB  
**Related roadmap section:** Milestone 3 — Database explorer

## User outcome

After connecting to PostgreSQL, a developer can browse schemas and tables, then inspect table columns, indexes, and foreign keys.

## Scope

### In scope
- Read visible PostgreSQL schemas and their tables/views using the active in-memory connection session.
- Show column types, nullability, defaults, indexes, and foreign-key relationships.
- Provide explicit loading, empty, permission-denied, and request-failure states.

### Out of scope
- SQL execution, table data browsing, schema changes, multiple active connections, persistence, and non-PostgreSQL databases.

## Acceptance criteria

- [x] Typed routes expose visible schemas, tables, and table metadata.
- [x] Metadata catalog values are parameterized; hidden schemas and unknown tables are not exposed.
- [x] The UI supports schema/table navigation and displays columns, indexes, and foreign keys.
- [x] Empty schemas, no active session, permission failures, and metadata request errors are clear.
- [x] Backend route tests and frontend behavior tests cover successful and negative paths.

## Design and contracts

- UI/API/data flow: `DatabaseExplorer` calls the explorer API client only while the user has an active connection; NestJS reads PostgreSQL catalogs through the active session client.
- API request/response changes:
  - `GET /api/schemas` → `{ name }[]`
  - `GET /api/schemas/:schemaName/tables` → `{ name, type }[]`
  - `GET /api/schemas/:schemaName/tables/:tableName` → table columns, indexes, and foreign keys
- Persistence/migrations: none; connection sessions remain transient in backend memory.
- Compatibility considerations: supports PostgreSQL tables, partitioned tables, views, materialized views, and foreign tables; schema names use PostgreSQL's 63-byte identifier limit.

## Implementation slices

1. Add typed metadata API routes backed by parameterized `pg_catalog` queries and the active session client.
2. Add connected-only frontend navigation with explicit loading, empty, and error states.
3. Verify API/UI behaviors and update architecture, setup, and roadmap evidence.

## Security and failure modes

- Trust boundaries: schema identifiers are untrusted path values and are only passed as PostgreSQL query parameters.
- Permission model: schema listing is restricted to schemas where the active role has `USAGE`; database catalog permission errors are translated to safe API errors.
- Timeouts, limits, cancellation: fixed read-only catalog queries only; no user SQL is accepted. Browser metadata requests are aborted when selections change or the explorer unmounts.
- Secrets and data sent externally: no credentials or table rows are returned or sent externally.
- Failure/empty/permission-denied states: no session and transient catalog failures return safe service errors; role denial returns 403; unavailable schemas/tables return 404; empty lists are rendered explicitly.

## Verification

- Unit tests: connection lifecycle tests remain in the backend suite.
- Integration tests: explorer API route tests cover schema/table/detail response shapes, no session, empty results, parameterization, and permission errors.
- UI/e2e checks: frontend tests cover navigation, metadata display, empty results, and surfaced failures.
- Lint/type/build commands: `npm run check` and `npm run test:e2e`.

## Documentation and rollout

- User/developer docs: README, architecture API shape, and this milestone record.
- Configuration/migration notes: no changes.
- Rollback or cleanup: remove the explorer module/UI and its catalog queries; no persistent state or migrations to clean up.

## Completion evidence

- Checks run and outcomes: `npm run check` passed (18 unit tests); `npm run test:e2e` passed (11 API tests); live API verification against the disposable PostgreSQL demo passed.
- Known gaps/risks: catalog visibility remains dependent on the configured PostgreSQL role's permissions.
- Decision to mark roadmap complete: complete; the demo schema and full table metadata response were verified live.
