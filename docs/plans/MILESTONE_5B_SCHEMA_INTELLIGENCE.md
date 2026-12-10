# Milestone: Read-only schema intelligence

**Status:** Proposed
**Owner:** AllinDB
**Related roadmap section:** Milestone 5b — Read-only schema intelligence

## User outcome

A developer can visualize visible PostgreSQL relationships, compare schema snapshots across environments, revisit saved queries, export bounded results, and inspect a plain query plan without changing the target database.

## Scope

### In scope
- ER diagram from visible tables and foreign keys.
- Permission-aware schema snapshots and diffs between two profiles/environments.
- Opt-in local query history and saved queries with retention/deletion controls.
- Bounded CSV and JSON result export.
- Plain `EXPLAIN` viewer.

### Out of scope
- Schema mutation or migration generation/application.
- `EXPLAIN ANALYZE`, automatic execution, or privileged monitoring.
- Treating missing metadata as proof of object deletion.
- Persisting query results by default or uploading history/snapshots externally.

## Acceptance criteria

- [ ] Diagram renders visible entities and foreign-key relationships and clearly handles missing/inaccessible metadata.
- [ ] Snapshots record metadata coverage; diffs distinguish added/removed/changed objects from unknown or permission-limited objects.
- [ ] User can compare two profiles even though only one target session is active at a time.
- [ ] Query history is opt-in, bounded by documented retention, deletable, and does not persist results by default.
- [ ] Saved queries are local and deletable; saved SQL and history are treated as potentially sensitive.
- [ ] CSV and JSON exports are bounded, correctly encoded, and disclose truncation; no credentials are included.
- [ ] Plain `EXPLAIN` returns a readable plan; `EXPLAIN ANALYZE` and execution-oriented options are rejected server-side.
- [ ] Tests cover partial permissions, schema drift, empty schemas, result bounds, export errors, and query-plan policy.

## Design and contracts

- UI/API/data flow: define typed diagram, snapshot/diff, history, export, and explain contracts before implementation.
- API request/response changes: use NestJS DTOs and bounded responses; do not trust profile labels as target identity.
- Persistence/migrations: explicitly define local storage, query history opt-in, retention, deletion, and snapshot completeness; no target database writes.
- Compatibility considerations: PostgreSQL catalog visibility varies by role; diffs must communicate incomplete observations.

## Implementation slices

1. Define schema snapshot representation, coverage markers, comparison rules, and permission semantics.
2. Add diagram and snapshot/diff APIs and UI using only visible catalog metadata.
3. Add opt-in local query history/saved-query behavior and bounded export.
4. Add plain `EXPLAIN` policy/viewer and prove `EXPLAIN ANALYZE` rejection.
5. Validate permission, privacy, limits, and UX behavior with tests.

## Security and failure modes

- Trust boundaries: target catalog/results, persisted local SQL/schema data, browser export, and database text are untrusted.
- Permission model: use current least-privilege read-only role; no privilege escalation to complete snapshots.
- Timeouts, limits, cancellation: reuse query timeout/cancellation and row/byte caps; bound snapshot and export sizes.
- Secrets and data sent externally: no credentials in snapshots, history, exports, or AI context; no external upload of persisted records.
- Failure/empty/permission-denied states: differentiate empty, inaccessible, incomplete, stale, and failed observations; never silently equate them.

## Verification

- Unit tests: snapshot comparison/coverage semantics, `EXPLAIN` policy, encoding, and bounds.
- Integration tests: catalog permission variation, query history persistence/deletion, and export endpoints.
- UI/e2e checks: diagram navigation, cross-profile comparison, history opt-in, export, and plain plan rendering.
- Lint/type/build commands: `npm run check` and `npm run test:e2e`.

## Documentation and rollout

- User/developer docs: explain history defaults/retention, schema visibility caveats, export limits, and plain `EXPLAIN`.
- Configuration/migration notes: document local data location and cleanup behavior.
- Rollback or cleanup: user can delete history, saved queries, and snapshots; no target schema changes are made.

## Completion evidence

- Checks run and outcomes:
- Known gaps/risks:
- Decision to mark roadmap complete:
