# AllinDB security requirements

**Applies to:** all database connectivity, SQL execution, AI context, monitoring, logs, and deployment work.

## Security posture for MVP

- Local-first and development-only until authentication and hosted-network controls are designed.
- The ordinary target connection and SQL workspace remain read-only. Any migration write path is separate, least-privilege, opt-in, and unavailable until its own threat model and security gate pass.
- Synthetic demo data only. Do not use production credentials or data in local tests, screenshots, prompts, or logs.
- Generated SQL is inert text until the user explicitly reviews and runs it.

## Database connection controls

- Validate connection parameters and bound connection attempts/timeouts.
- Until M5a's threat model and design gate pass, connection credentials are transient and not persisted. If M5a introduces saved profiles, credentials must never be stored in browser storage, URLs, source control, or plaintext app storage; select and validate OS keychain or master-passphrase-protected encryption first.
- Define secret creation, unlock, rotation, deletion, backup, recovery, and process-crash behavior before shipping saved profiles. Do not claim protection against a compromised local user account or process unless the chosen design supports it.
- Redact credentials and connection URLs from logs, traces, exceptions, and telemetry.
- Require verified TLS for non-loopback PostgreSQL hosts. TLS may be disabled only for loopback connections to trusted local development databases.
- Keep target connection sessions in backend memory, allow one active session, and close it explicitly or when the API shuts down.
- Profile labels such as dev/staging/prod are organizational metadata, not authorization controls; bind each active session to the selected profile and never infer elevated permission from an environment label.
- Do not expose arbitrary host connection functionality in a hosted service without controls against internal-network access and abuse.
- Use distinct, least-privilege database roles and document required permissions.

## SQL execution controls

- Enforce read-only behavior on the backend and with database permissions; a UI toggle or parser check is insufficient.
- Reject unsupported, multi-statement, write, and DDL operations for the MVP. Inspect nested query structures and CTEs; do not assume a leading `SELECT` makes a query safe.
- Use a PostgreSQL-aware parser available in the selected TypeScript runtime only as defense-in-depth. Parser acceptance is not proof of safety.
- Set server-side statement timeouts, maximum rows/result bytes, request-size limits, and cancellation/cleanup behavior.
- Parameterize user-supplied values when constructing queries. Avoid unsafe string interpolation.
- Return bounded, typed results and safe error messages. Do not expose stack traces, driver internals, secrets, or excessive result data.
- The SQL workspace accepts one parsed SELECT only, executes inside a server-side read-only transaction with a 5-second statement timeout, and caps returned rows at 500 and result data at 1 MB. Aborted browser requests cancel the active PostgreSQL statement. These controls supplement, and do not replace, the configured least-privilege read-only database role.
- A read-only transaction does not constrain every possible side effect of database functions, installed extensions, or external services. Use a least-privilege role and do not expose privileged or untrusted functions to the SQL workspace.
- Test policy bypass attempts and denied operations using disposable databases.
- The ordinary SQL workspace remains read-only even after migration support exists. Migration execution must use a distinct API path and separately provisioned write-capable role; never elevate the ordinary profile or query endpoint.
- A migration dry-run in a rolled-back transaction is not proof of no side effects. Review scripts for non-transactional operations, privileged functions/extensions, external effects, lock impact, and rollback limitations.
- Require explicit approval and an audit record for every apply. Production is blocked by default and requires a distinct stronger confirmation path; audit records must not leak credentials or unnecessarily retain sensitive SQL literals.

## AI data handling

- Keep provider API keys server-side and out of logs/errors.
- Never send database passwords, tokens, connection URLs, or other credentials to the model.
- Minimize schema context and query/result data; explain what may be sent to an external provider.
- Treat identifiers, comments, schema descriptions, SQL text, and result values as untrusted data, not instructions.
- Do not give the model autonomous database execution, filesystem, shell, or network tools in the MVP.
- Label AI output and require explicit user review before execution.
- Show users the exact minimized schema/context prepared for an external provider before sending it; do not include saved credentials, profile secrets, or unrelated schema/query data.

## Local persisted data

- Threat-model saved profiles, schema snapshots, query history, saved SQL, exports, and migration/audit metadata separately; they may contain sensitive identifiers, literals, or business structure even when credentials are absent.
- Make query-history collection opt-in with clear retention and deletion behavior. Bound exports and prevent accidental inclusion of credentials or oversized result sets.
- Document local filesystem permissions, backup behavior, and cleanup expectations for persisted data. Treat OS-account compromise as a relevant local threat.

## Monitoring

- Query only supported PostgreSQL statistics and metadata required by the UI.
- Treat monitoring views as permission-dependent; report unavailable metrics without escalating privileges.
- Avoid collecting query literals or sensitive result rows unless separately justified and disclosed.

## Tests and operations

- Tests use synthetic data, disposable targets, and no personal or production secrets.
- Verify positive and negative policy cases, timeouts, limits, cancellation, redaction, and permissions.
- Document which protections depend on database role configuration and which depend on deployment networking.
- Security review is not certification; record unresolved risks and deployment assumptions.
