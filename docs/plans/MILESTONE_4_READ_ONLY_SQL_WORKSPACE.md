# Milestone: Read-only SQL workspace

**Status:** Complete
**Owner:** AllinDB
**Related roadmap section:** Milestone 4 — Read-only SQL workspace

## User outcome

After connecting to PostgreSQL, a developer can enter and run a single read-only SELECT, inspect its bounded result set, and cancel a running request.

## Scope

### In scope
- Connected-only SQL editor and explicit running, success, canceled, empty, and error states.
- Typed `POST /api/query` endpoint with server-side PostgreSQL statement checks.
- Read-only transaction, statement timeout, row and byte caps, streaming rows, and cancellation.
- Safe database errors and tests for allowed and denied behavior.

### Out of scope
- Write/DDL execution, SQL parameters, saved queries, multiple active connections, Monaco Editor integration, and AI-generated SQL.

## Acceptance criteria

- [x] A connected user can execute a single SELECT query and inspect typed columns and rows.
- [x] The backend rejects multi-statement, write, DDL, transaction-control, and row-locking SQL, including write statements inside CTEs.
- [x] PostgreSQL execution uses a read-only transaction and a 5-second statement timeout.
- [x] Results are limited to 500 rows and 1 MB of result data; oversized individual rows are omitted and marked truncated.
- [x] Aborting the HTTP request cancels the active PostgreSQL query and rolls back its transaction.
- [x] The UI exposes execution status, safe errors, cancellation, and result truncation.
- [x] Backend policy/API and frontend behavior tests cover positive and negative paths.

## Design and contracts

- UI/API/data flow: `SQLWorkspace` submits query text to the API and renders the typed response; aborting the request cancels the server operation.
- API request/response changes: `POST /api/query` accepts `{ query: string }` and returns `{ columns: string[], rows: JsonValue[][], rowCount: number, truncated: boolean }`.
- Persistence/migrations: none.
- Compatibility considerations: `pgsql-ast-parser` accepts common PostgreSQL SQL syntax; unsupported parser syntax fails closed. SQL parameters are not currently supported.

## Implementation slices

1. Add parser policy, read-only transaction execution, cursor-based row retrieval, caps, safe errors, cancellation, and API route.
2. Serialize all operations using the active PostgreSQL client to prevent explorer reads from interleaving with query transactions.
3. Add connected-only SQL editor, execution status, results, errors, and cancellation UI.
4. Update security, architecture, setup, and milestone documentation; verify project checks and disposable database behavior.

## Security and failure modes

- Trust boundaries: user SQL and database-provided values are untrusted; input is parsed and re-rendered from the AST.
- Permission model: the active least-privilege PostgreSQL role remains read-only; each user query executes in a server-side read-only transaction.
- Timeouts, limits, cancellation: 5-second statement timeout, at most 500 returned rows, at most 1 MB of result data, and browser request cancellation.
- Secrets and data sent externally: query text and result data remain within the local application; no connection secrets are returned or logged.
- Failure/empty/permission-denied states: parser/policy failures use safe 400 errors; permission errors use safe 403 responses; timeouts use 504; empty results and truncation are explicit.

## Verification

- Unit tests: parser policy, read-only transaction setup, bounded results, cancellation, and safe failures.
- Integration tests: API success, no session, rejected write/multi-statement input, and permission failures.
- UI/e2e checks: query execution, bounded result display, safe API errors, and cancellation behavior.
- Lint/type/build commands: `npm run check` and `npm run test:e2e`.

## Documentation and rollout

- User/developer docs: README, architecture, security requirements, and roadmap.
- Configuration/migration notes: no changes.
- Rollback or cleanup: remove the query module and workspace UI; no persistent state or migrations.

## Completion evidence

- Checks run and outcomes: `npm run check` passed (lint, frontend/backend builds, 11 frontend tests, and 26 backend tests); `npm run test:e2e` passed (15 API tests); `npm audit --omit=dev` reported 0 vulnerabilities. Live PostgreSQL 17 verification confirmed successful reads, write rejection, timeout/rollback recovery, 500-row and 1 MB row caps, and client cancellation followed by a successful query.
- Known gaps/risks: unsupported SQL parser syntax and bind parameters fail closed. Read-only transactions do not prevent all external side effects from privileged functions or extensions. Cancellation uses node-postgres 8 support and must be revalidated before a major driver upgrade.
- Decision to mark roadmap complete: complete; the acceptance criteria and exit gate were verified with unit, API, and live disposable PostgreSQL checks.
