# AllinDB product brief

**Status:** Updated product scope; new capabilities remain milestone-gated

## Product intent

AllinDB is a local-first PostgreSQL developer workspace for managing database environments, understanding schemas, working with read-only SQL, reviewing AI assistance, and (after a separate security-gated milestone) applying controlled migrations.

## Primary user

A software developer who works with PostgreSQL and wants to inspect unfamiliar schemas, run queries, and get help writing or understanding SQL without switching among several tools.

## Selected implementation stack

- Frontend: React + TypeScript + Vite.
- Backend: Node.js + NestJS + TypeScript.
- Local PostgreSQL: Podman Compose and a disposable synthetic demo database.
- Target database connectivity: `pg` (node-postgres), selected for later connection/explorer milestones.

## Core user journey

1. Start AllinDB locally and open the web interface.
2. Enter PostgreSQL connection details and test the connection.
3. Switch among saved development, staging, or production connection profiles, while connecting to one target at a time.
4. Browse schemas, tables, columns, indexes, and foreign-key relationships; compare schema snapshots across environments.
5. Write and execute a bounded read-only query, inspect history/results, and export bounded results.
6. Ask the assistant to generate or explain SQL; inspect its minimized context and output before deciding what to do.
7. (After the controlled-change security gate) review, dry-run, and explicitly approve a migration for a non-production environment.
8. View basic available database health information.

## MVP scope

- PostgreSQL only; saved connection profiles with one active target connection at a time.
- Local-first web experience.
- Connection test, protected saved profiles, and transient active connection sessions.
- Schema/table/column/index/foreign-key exploration.
- Read-only ER diagrams, schema snapshots/diffs, opt-in query history, saved queries, bounded CSV/JSON export, and plain `EXPLAIN`.
- SQL editor, read-only execution, row/result limits, timeout and cancellation.
- AI SQL generation, explanation, schema design proposals, error explanation, and query fixes; assistant output is never auto-executed.
- A separately permissioned, explicitly approved migration workflow, introduced only after security review; ordinary SQL remains read-only.
- Basic monitoring using PostgreSQL information visible to the configured role.
- Clear loading, empty, permission, error, and unavailable-metric states.

## Explicit non-goals for MVP

- Automatic query execution by AI.
- Uncontrolled write or DDL execution, AI auto-execution, or production changes by default.
- Multi-user organizations, collaboration, role administration, or billing.
- MySQL, SQLite, or other target database engines.
- Autonomous tuning agents or automatic index/schema changes.
- Production-grade hosted access to arbitrary databases.
- Claims of a complete database observability platform.

## Product quality goals

- A beginner can connect to the included local demo database by following the setup guide.
- The user can distinguish generated SQL from executed SQL.
- Unsafe operations are rejected by backend policy and limited database privileges, not merely hidden in the UI.
- Failures explain what happened without disclosing secrets or raw internal stack traces.
- The app remains understandable and useful when permissions or monitoring settings are limited.

## MVP acceptance criteria

1. A clean local setup starts the frontend, API, and disposable PostgreSQL demo target from documented instructions.
2. Saved profiles protect secrets at rest, allow profile switching with one active session, and return safe errors for invalid credentials, unreachable hosts, and insufficient permissions.
3. The explorer and ER diagram show supported PostgreSQL metadata and handle empty, denied, and partially visible schemas.
4. Schema snapshots/diffs distinguish observed changes from permission gaps; query history and saved queries have explicit storage/retention behavior.
5. Read-only SQL runs with server-enforced timeout and result limits; disallowed statements and `EXPLAIN ANALYZE` fail closed; exports are bounded.
6. Query results and errors are rendered clearly; cancellation is supported if the selected driver path allows it.
7. AI can generate, explain, propose, and repair SQL using inspectable minimized context without receiving connection secrets; output requires user review and is never automatically executed.
8. The controlled migration workflow uses separate write credentials, explicit approvals, non-production dry-runs, default production blocking, and auditable environment status; ordinary SQL remains read-only.
9. Monitoring displays supported metrics or clearly reports why they are unavailable.
10. Tests cover each acceptance criterion at the appropriate layer, and setup/security documentation matches the shipped behavior.
