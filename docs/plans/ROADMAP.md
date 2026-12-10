# AllinDB implementation roadmap

**Status:** Milestones 1-4 complete; saved connections and environments (M5a) are next. AI SQL assistance moves to M6.

## Milestone 0 — Product and engineering baseline

- [x] Confirm the MVP and non-goals in `docs/product/PRD.md`.
- [x] Select local-first deployment and NestJS/TypeScript stack in `docs/architecture/ARCHITECTURE.md`.
- [x] Review the security requirements in `docs/SECURITY.md`.
- [x] Select npm workspaces, Node.js 24, and local Podman Compose for the initial scaffold.

**Exit gate:** satisfied for initial foundation; future database/AI work must still follow the security doc.

## Milestone 1 — Repository foundation

- [x] Create frontend and backend app skeletons.
- [x] Add Podman Compose with a synthetic demo PostgreSQL database.
- [x] Add environment examples, health checks, format/lint/type/test commands, and CI baseline.
- [x] Document clean setup and teardown.

**Exit gate:** frontend/API startup, code checks, Compose configuration, and disposable PostgreSQL initialization verified. Podman reported a rootless network cleanup permission error on shutdown; check local container state if cleanup did not complete. No production telemetry is enabled by default.

**Evidence:** `npm run check` passed (lint, frontend/backend build, and unit tests: 2 passed); `npm run test:e2e` passed (1 test); `npm audit --omit=dev` reported 0 vulnerabilities; `podman compose --env-file .env.example config` rendered successfully. Podman pulled the PostgreSQL 17 image, built the local init image, initialized the database and sample rows; the restricted role read all 3 sample rows and was denied temporary-table creation. `podman compose down` then reported a rootless network cleanup permission error, so container cleanup status should be checked locally.

## Milestone 2 — PostgreSQL connection session

- [x] Build connection form and connection test.
- [x] Implement backend connection lifecycle and safe error translation.
- [x] Use the demo's least-privilege read-only role.
- [x] Ensure secrets are not persisted or logged.

**Exit gate:** met. Valid and invalid connections are handled safely against the disposable PostgreSQL target; tests cover failures and secret redaction.

**Evidence:** connection UI and `/api/connections` test/start/stop routes are implemented. Unit and API tests use fake PostgreSQL clients to cover lifecycle, input validation, error translation, TLS enforcement, and secret redaction. Manual live checks against the disposable PostgreSQL 17 demo verified the read-only role, successful test and session lifecycle, safe invalid-password handling, unreachable-host errors, and remote TLS enforcement. `npm run check`, `npm run test:e2e`, and `npm audit` pass with 0 vulnerabilities. Docker Compose was used because Podman is unavailable in the current environment; the disposable container and network were stopped after verification, and its volume was preserved.

## Milestone 3 — Database explorer

- [x] Discover visible schemas, tables, columns, indexes, and foreign keys.
- [x] Implement typed API contracts and explorer navigation.
- [x] Handle empty schemas, partial permissions, loading, and failures.

**Exit gate:** met. The demo schema is browsable and backend API tests cover supported metadata.

**Evidence:** `npm run check` passed (lint, frontend/backend builds, and unit tests: 18 passed); `npm run test:e2e` passed (11 tests). Live API verification against the local disposable PostgreSQL demo returned the visible schema, table, column, and index metadata using the read-only role; the demo table correctly has no foreign keys. Tests also cover empty schemas/tables, missing sessions, metadata permission failures, hidden schemas, safe errors, and parameterized identifiers.

## Milestone 4 — Read-only SQL workspace

- [x] Add SQL editor and query lifecycle states.
- [x] Add server-side SQL policy, read-only transaction/role, timeout, row/result limits, and cancellation.
- [x] Render bounded result sets and safe errors.
- [x] Add tests that prove writes and DDL are denied.

**Exit gate:** accepted read queries work; forbidden operations fail closed; limits and timeouts are verified.

**Evidence:** `npm run check` passed (lint, frontend/backend builds, 11 frontend tests, and 26 backend tests); `npm run test:e2e` passed (15 API tests). Live verification against the disposable PostgreSQL 17 demo returned all 3 sample rows; rejected `UPDATE` with HTTP 400; returned HTTP 504 for `pg_sleep` at the server timeout and recovered; returned 500 of 501 generated rows; omitted a 1,000,001-byte row; and canceled an in-flight query before a follow-up read recovered in 37 ms. The isolated demo container, network, and volume were removed after verification. `npm audit --omit=dev` reported 0 vulnerabilities.

## Milestone 5a — Saved connections and environments

- [ ] Complete and review `docs/SECURITY_THREAT_MODEL.md` before implementing persistence.
- [ ] Choose and validate encrypted secret storage (OS keychain or a master passphrase); do not store plaintext credentials.
- [ ] Persist connection profiles tagged dev, staging, or prod, with explicit secret lifecycle and deletion behavior.
- [ ] Support switching profiles while retaining one active target session at a time.
- [ ] Test encryption/keychain failure, locked or missing passphrase, profile deletion, redaction, TLS, and safe recovery.

**Exit gate:** the reviewed threat model and storage decision are reflected in security documentation; connection secrets remain protected at rest and absent from logs/browser storage; profile and session behavior is verified.

**Plan:** [MILESTONE_5A_SAVED_CONNECTIONS.md](MILESTONE_5A_SAVED_CONNECTIONS.md)

## Milestone 5b — Read-only schema intelligence

- [ ] Generate an ER diagram from visible tables and foreign keys, with partial-permission states.
- [ ] Capture schema snapshots and compare two connections/environments; report additions, removals, and changed metadata.
- [ ] Add opt-in query history and saved queries with documented local storage and retention.
- [ ] Export bounded query results as CSV and JSON.
- [ ] Add a plain `EXPLAIN` viewer; reject `EXPLAIN ANALYZE` and any execution-oriented option.
- [ ] Test permissions, unsupported metadata, large results, sensitive SQL handling, and safe errors.

**Exit gate:** all features remain read-only; schema and query data storage/export behavior is explicit, bounded, and tested; comparisons handle incomplete visibility without presenting unknown differences as facts.

**Plan:** [MILESTONE_5B_SCHEMA_INTELLIGENCE.md](MILESTONE_5B_SCHEMA_INTELLIGENCE.md)

## Milestone 6 — AI SQL assistant

- [ ] Add provider adapter and server-side configuration.
- [ ] Generate and explain SQL using minimized schema context; include schema design proposals, explain-this-error, and fix-this-query.
- [ ] Show the exact schema/context sent to the provider and minimize it by task.
- [ ] Label all generated output and require user review; never execute assistant output automatically.
- [ ] Test provider failures, prompt/data boundaries, context minimization, and missing configuration.

**Exit gate:** AI suggestions are useful, secrets are excluded, sent context is inspectable, and no assistant path executes queries automatically.

## Milestone 7 — Controlled change workflow

- [ ] Define and review a separate write-security policy and threat model before implementation; preserve the read-only SQL workspace and its role.
- [ ] Turn reviewed scripts into versioned migrations with up/down scripts and checksums.
- [ ] Dry-run migrations in a rolled-back transaction against non-production targets; clearly disclose that rollback does not neutralize every possible side effect.
- [ ] Apply only through a separate write-capable least-privilege role after explicit user approval; record an audit trail without credentials or sensitive SQL literals.
- [ ] Block production by default and require a distinct, stronger confirmation path to remove the block.
- [ ] Show migration status per environment and test partial failure, interrupted execution, drift, permissions, and recovery.

**Exit gate:** no write capability is added to ordinary connections or the SQL workspace; non-production apply, production blocking, approvals, audit, and recovery are reviewed and verified.

## Milestone 8 — Basic monitoring

- [ ] Select a small, permission-compatible set of PostgreSQL metrics.
- [ ] Add monitoring API and dashboard states.
- [ ] Handle unavailable statistics without requesting elevated privileges.

**Exit gate:** supported metrics and permission-based unavailable states are tested and documented.

## Milestone 9 — MVP hardening

- [ ] Add end-to-end happy path and critical negative-path coverage across profiles, schema intelligence, AI, change workflow, and monitoring.
- [ ] Review dependency/configuration hygiene, logging, privacy, accessibility, and recovery behavior.
- [ ] Complete `release-readiness` review; document limitations and known issues.

**Exit gate:** PRD acceptance criteria are met; all applicable checks pass; remaining risks are explicit.

## Milestone 10 — Distribution decision

Evaluate local developer tool, hosted service, or desktop packaging. Hosted deployment is blocked until authentication, tenant isolation, encrypted secret management, network egress protections, quotas, and operational response are designed and reviewed.

**Exit gate:** chosen distribution has a deployment-specific threat model, setup guide, and support boundary.

## Post-MVP — Retrieval and controlled AI agents

- [ ] Add retrieval over approved documentation and schema metadata, with source references and freshness rules.
- [ ] Evaluate PostgreSQL `pgvector` or a managed vector store only after defining corpus size, isolation, deletion, and indexing requirements.
- [ ] Add agent orchestration as a separate NestJS module with narrowly scoped tools and explicit policy checks.
- [ ] Keep SQL execution behind the same read-only authorization, timeout, limit, and user-confirmation path; agents do not receive unrestricted database credentials or arbitrary execution tools.
- [ ] Consider a Python service only if a concrete ML/embedding/reranking capability cannot be served reasonably by the TypeScript provider ecosystem.

**Exit gate:** retrieval is permission-scoped and traceable; every agent action is bounded, observable, and covered by security tests.

## Working rule

Use `docs/plans/MILESTONE_TEMPLATE.md` for each milestone. Do not check an item complete based only on code presence; require tests or other observable evidence. M5a must close the persisted-secret design gate before profiles are implemented; M7 must close its separate write-policy gate before any migration can be applied. Update this roadmap after verification, not before.
