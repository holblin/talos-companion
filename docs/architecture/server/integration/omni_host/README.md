[Parent](../README.md)

# Guided Omni reconciliation

## Contract

Only the active issuer’s authenticated administrator can request a review or confirm an apply with CSRF protection. Require the administrator email in Omni initialUsers. Hash the pinned container ID, exact primary YAML, previous callback and desired settings including credentials. Return changed field names and public origins. Never return the live document or persist the temporary service key.

```mermaid
sequenceDiagram
    actor Owner
    participant Companion
    participant Helper as Unraid helper
    participant Omni
    Owner->>Companion: Review
    Companion->>Helper: Desired settings over Unix socket
    Helper-->>Owner: Redacted diff and revision via Companion
    Owner->>Companion: Confirm with revision and short-lived key
    Companion->>Companion: Recheck issuer and all endpoints
    Companion->>Helper: Apply reviewed revision
    Helper->>Omni: Test authenticated read over local TLS
    Helper->>Helper: Save private original and atomically replace YAML
    Helper->>Omni: Restart pinned container and wait for readiness
    Helper->>Omni: Apply S3 resource
    alt Both steps succeed
        Helper-->>Companion: Return rollback filename
        Companion->>Companion: Save callback and reset recovery evidence
    else Restart or S3 fails
        Helper->>Omni: Restore unchanged replacement and restart
        Helper-->>Companion: Report rollback and S3 uncertainty
    end
```

The separate root process accepts UID 99 in the Companion PID namespace. Companion requires a root peer. Only fixed Docker operations and a pinned origin pair are accepted. A successful read does not prove write permission. A timeout, interrupted process or callback persistence failure requires manual reconciliation. S3 changes are outside YAML rollback.

- `POST /api/omni/host/preview`
- `POST /api/omni/host/apply`

## Implementation

- Implementation [server/integration/omni_host/mod.rs](../../../../../server/integration/omni_host/mod.rs)

## Acceptance scenario

Verify preview without mutation. Reject a changed revision or unapproved operation before updating Omni.
