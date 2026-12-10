# Milestone: Saved connections and environments

**Status:** Proposed
**Owner:** AllinDB
**Related roadmap section:** Milestone 5a — Saved connections and environments

## User outcome

A developer can save several PostgreSQL connection profiles, label them by environment, and switch between them without re-entering credentials, while only one target session is active at a time.

## Scope

### In scope
- Protected local connection profiles with dev/staging/prod labels.
- Secure secret storage selected from OS keychain or master-passphrase-based encryption after threat-model review.
- Profile CRUD, safe switching, active-session lifecycle, and visible target identity.
- Clear lock/unlock, unavailable-secure-store, and recovery states.

### Out of scope
- Multiple simultaneously active target connections.
- Hosted/multi-user profile synchronization or cloud secret storage.
- Treating environment labels as permissions or automatically granting different database roles.
- Any write capability or change to the read-only SQL workspace.

## Acceptance criteria

- [ ] The threat model and storage design are reviewed before credential persistence is implemented.
- [ ] A user can create, view, edit, select, and delete profiles with environment labels.
- [ ] Credentials are never stored in plaintext or browser storage; there is no success-shaped fallback when the secure store is unavailable.
- [ ] Secret unlock, rotation, deletion, restart, backup, and recovery behavior is documented and testable.
- [ ] Switching profiles closes or cleanly ends the previous active session before connecting to the next; only one target is active.
- [ ] The UI clearly identifies the selected target independently of its environment label.
- [ ] Logs, errors, telemetry, browser state, and tests do not reveal credential values or connection URLs.
- [ ] Verified TLS remains required for non-loopback hosts; connection failures leave no stale session.
- [ ] Tests cover invalid credentials, secure-store failure, lock/unlock, profile deletion, restart, switching, and permission failures.

## Design and contracts

- UI/API/data flow: establish typed profile and secret-unlock contracts before frontend/backend implementation; secrets must not be returned in profile-list responses.
- API request/response changes: define DTOs for profile metadata and secret operations; never accept or return secrets in URLs or status responses.
- Persistence/migrations: decide only after the threat-model review; keep profile metadata and target database access clearly separated.
- Compatibility considerations: support the approved local platforms and explicitly report unsupported keychain/encryption states.

## Implementation slices

1. Review `docs/SECURITY_THREAT_MODEL.md`; choose the storage model and document lifecycle/recovery decisions.
2. Define backend profile DTOs, secret-store interface, persistence boundary, session switching, and redacted errors.
3. Add profile/environment UI, selected-target confirmation, and explicit lock/unlock/failure states.
4. Verify storage, lifecycle, TLS, and regression behavior with focused tests and disposable PostgreSQL.

## Security and failure modes

- Trust boundaries: local OS account, frontend, backend process, secret store, and user-selected target.
- Permission model: profiles do not grant database permissions; PostgreSQL roles remain the authority.
- Timeouts, limits, cancellation: retain existing connection timeout and one-active-session rules; close prior session on switch.
- Secrets and data sent externally: credentials remain local; never send them to AI providers, logs, browser persistence, or telemetry.
- Failure/empty/permission-denied states: secure-store failure and unlock failure are explicit and fail closed; profile metadata can be distinguished from connection availability.

## Verification

- Unit tests: profile validation, secret-store lifecycle, redaction, and session switching.
- Integration tests: persistence/restart, secure-store failures, connection test/start/stop, and TLS policy.
- UI/e2e checks: profile CRUD, environment selection, target confirmation, lock/unlock, and failure recovery.
- Lint/type/build commands: `npm run check` and `npm run test:e2e`.

## Documentation and rollout

- User/developer docs: README, architecture, security requirements, threat model, and roadmap.
- Configuration/migration notes: document platform requirements and any passphrase/keychain setup.
- Rollback or cleanup: define profile export/deletion and migration behavior without leaving plaintext secret residue.

## Completion evidence

- Checks run and outcomes:
- Known gaps/risks:
- Decision to mark roadmap complete:
