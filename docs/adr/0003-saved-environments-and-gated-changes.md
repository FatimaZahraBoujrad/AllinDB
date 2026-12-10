# ADR 0003: Saved environments and gated database changes

- **Status:** Accepted
- **Date:** 2026-12-10
- **Decision owners:** Project owner

## Context

The original MVP boundary supports one transient PostgreSQL connection and a read-only SQL workspace. The product roadmap is expanding to cover multiple saved environments and schema lifecycle work. Persisting credentials changes the local threat model; applying migrations introduces a write path that must not weaken ordinary read-only access.

## Decision

Reorder the roadmap so protected saved connections/environments (M5a) and read-only schema intelligence (M5b) precede the AI assistant (M6). Keep controlled migrations as a later, separate milestone (M7), followed by monitoring, hardening, and a distribution decision.

M5a must complete a reviewed threat model and select a validated OS keychain or master-passphrase encryption design before persisting credentials. M7 must define and pass a separate write-security review before implementation or use. Migration execution must remain separate from the ordinary read-only SQL workspace, use a distinct least-privilege write role, require explicit approval, block production by default, and provide auditable status.

This ADR approves the staged roadmap direction, not a specific secret-storage implementation or an enabled database write path.

## Consequences

- The product scope now includes durable local connection profiles and schema/query metadata, requiring explicit persistence, retention, deletion, and recovery decisions.
- Environment labels do not confer permissions or prove target identity.
- Existing read-only SQL policy, credentials, and role remain unchanged.
- Migration dry-runs cannot guarantee absence of side effects; limitations and recovery must be addressed in M7.
- Hosted use remains blocked until its separate authentication, tenant-isolation, network-egress, and operational controls are designed.

## Revisit when

- The selected keychain/passphrase design cannot meet supported-platform or recovery requirements.
- A security review finds the proposed migration controls insufficient.
- The product owner changes the local-first or read-only-by-default posture.

## Approval

The milestone ordering and security gates are approved. Implementation details and each milestone's exit evidence remain subject to review before completion.
