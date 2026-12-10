# Security threat model: saved environments and controlled changes

**Status:** Proposed; required review before M5a implementation
**Scope:** Local-first AllinDB profiles, schema intelligence, AI context, and the proposed M7 migration workflow.

## Security objectives

- Keep PostgreSQL credentials confidential and out of logs, browser storage, prompts, exports, and source control.
- Preserve the existing read-only boundary for ordinary connections and SQL execution.
- Make local persistence of profiles, schema metadata, query history, and migrations explicit and controllable.
- Prevent accidental or unauthorized database changes; make any future write operation separate, reviewable, attributable, and fail-closed.
- Clearly distinguish unavailable or partially visible metadata from actual schema changes.

## Assets and trust boundaries

| Asset | Trust boundary / concern |
| --- | --- |
| PostgreSQL credentials and profile metadata | Local OS, AllinDB backend process, selected keychain or encrypted local storage |
| Active PostgreSQL sessions | In-memory backend state and one selected target at a time |
| Schema snapshots, query history, saved SQL, and exports | Local persistent storage; may reveal schema, business logic, or sensitive literals |
| AI prompts and generated scripts | Local app to configured external provider; user/database content is untrusted |
| Migration files and approvals | User-authored/reviewed content crossing into a separate write-capable executor |
| Target database | User-selected PostgreSQL server; privileges and catalog visibility vary by role |
| Environment labels | User-provided metadata; not proof of target identity or authorization |

## Threats and required controls

| Threat | Required control / evidence |
| --- | --- |
| Plaintext credential exposure from profile persistence, logs, backups, or browser storage | Select OS keychain or master-passphrase-based encryption before implementation; verify at-rest behavior, deletion, recovery, redaction, and failure handling. Never persist plaintext credentials. |
| Local process/account compromise exposes decrypted secrets | Minimize unlocked-secret lifetime; document the local threat boundary and avoid claiming protection from a compromised OS account. Require explicit unlock where the selected design supports it. |
| Wrong environment selected or labels spoofed | Display connection identity/host/database clearly; treat labels as non-security metadata; require confirmation for high-risk actions based on actual target details. |
| Schema/query persistence leaks sensitive structure or literals | Make history opt-in, bound retention, support deletion, and disclose local storage. Do not automatically persist query results. Review export path and content bounds. |
| Incomplete metadata appears as a schema deletion/change | Preserve per-object permission/visibility state; make snapshots comparable only when coverage is known; report uncertainty rather than fabricating a diff. |
| Prompt injection or sensitive context is sent to AI | Treat schema comments, identifiers, SQL, errors, and results as untrusted; minimize context and display exactly what will be sent; never include connection secrets. |
| AI-generated or hand-written migration is unsafe | Keep generated SQL inert. Require human review, up/down scripts, validation, non-production dry-run, and explicit approval; no AI-controlled apply. |
| Ordinary SQL path gains unintended write access | Preserve its read-only role, read-only transaction, parser policy, limits, and tests. Use a separate migration service, credentials, and API path. |
| Dry-run is mistaken for proof of safety | Explain transaction and rollback limits; test unsupported/non-transactional operations and block or explicitly handle them. Review functions/extensions, external effects, locks, and partial failure. |
| Production migration is applied accidentally | Block production by default; identify target independently of label; require a distinct high-friction confirmation and verify audit evidence. |
| Audit trail leaks secrets or is altered | Define required events, redaction, local access controls, retention, integrity limitations, and failure policy before applying writes. Do not log credentials or unnecessary query literals. |

## Decisions required before implementation

### M5a: protected saved profiles

- Choose OS keychain or master-passphrase-encrypted storage based on the supported local deployment platforms, backend access model, recovery, and dependency/security review.
- Define whether profiles contain encrypted credentials or references to a keychain secret; do not silently fall back to plaintext if the secure store is unavailable.
- Define unlock, lock, rotation, deletion, backup, recovery, API restart, and active-session behavior.
- Document the threat boundary: local-first deployment does not protect secrets from a compromised OS account or a fully compromised AllinDB process.

### M5b: schema intelligence

- Define which metadata and query data can be persisted, opt-in defaults, retention, deletion, export limits, and permission-aware snapshot completeness.
- `EXPLAIN ANALYZE` is not allowed; only plain `EXPLAIN` is in scope.

### M7: controlled change workflow

- Produce a separate write-specific threat model and obtain security review before enabling writes.
- Specify role provisioning, migration validation and checksums, approval identity, audit storage/integrity, transaction behavior, recovery, environment verification, and the production block.
- No migration apply path is authorized by this proposed threat model alone.

## Verification expectations

- Tests use synthetic data and disposable PostgreSQL targets; no personal/production credentials or datasets.
- Verify encrypted/keychain storage behavior and failure paths without printing secret values.
- Verify ordinary SQL writes remain denied when migration support is introduced.
- Verify unauthorized/ambiguous targets fail closed, production apply remains blocked by default, approvals are required, and audit entries are redacted.
- Review logs, error responses, AI context previews, and exports for accidental credential or sensitive-data disclosure.

## Open risks

- Local secret protection depends on the selected OS/key-management design and cannot generally withstand compromise of the user account or backend process.
- Transaction rollback does not guarantee reversal of all PostgreSQL or extension side effects.
- Schema snapshots and query history can be sensitive even when stored without credentials.
- Hosted use remains out of scope until authentication, tenant isolation, network egress protections, secret management, and operational response are designed.
