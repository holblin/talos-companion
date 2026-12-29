[Parent](../README.md)

# Backup coordinator

## Contract

Manual and scheduled runs share a lock with archive exports. New installations and upgrades preserve the existing archive-only behavior. An administrator can enable cluster requests, host capture or both. The service credential is encrypted locally using the recovery passphrase and bound to both HTTPS origin and issuer. Plan credentials, host authorization and run state are excluded from recovery files. A fresh installation must be reconnected.

- `GET /api/backup-plan`
- `POST /api/backup-plan`
- `POST /api/backup-run`

```mermaid
sequenceDiagram
    participant Caller as Admin or scheduler
    participant C as Coordinator
    participant O as Omni
    participant H as Optional host helper
    participant A as Archive writer
    Caller->>C: Start one run
    opt Fresh cluster snapshots
        C->>O: Discover visible clusters and request backups
        O->>C: Signed uploads for each UUID
        C->>C: Require a new receipt and current snapshot time
    end
    opt Host capture approved
        C->>H: Unique request in private mount
        H->>O: Stop, capture and restart
        H-->>C: Matching TAR after restart
    end
    C->>A: Require retained keys and matching file metadata
    A->>A: Commit encrypted archive locally
    A-->>Caller: Local result and optional remote transfer warning
```

A missing or stale receipt fails the run after five minutes. A host timeout after ten minutes requires checking Omni before retrying. A receipt is checked by UUID, key timestamp, unique receipt ID, size and modification time. It cannot distinguish another concurrent producer of a fresh upload for the same cluster. An interrupted run is never automatically replayed. Readback verifies encrypted bytes separately. The application never restores a live cluster.

## Checks

Reject cross-origin mutations, duplicate starts, stale origins and unapproved downtime. Confirm new receipts are retained, changed files fail the archive commit and temporary captures are cleaned on timeout and drop.

## Implementation

- Implementation [server/storage/coordinator/mod.rs](../../../../../server/storage/coordinator/mod.rs)

A shared plan stores a reference to the [automation account](../../integration/omni_account/README.md) and resolves the current encrypted key for each run. Reject missing or changed bindings.
