[Parent](../README.md)

# Omni backup API

## Contract

An administrator with CSRF protection submits a reviewed ID, both origins, explicit confirmation and a temporary service account key. Require the current issuer, callback, successful probe and login confirmation. Compare the request to stored HTTPS origins before and after a fresh TLS check. Use only the fixed S3 resource derived from Companion credentials. No user-provided file, command or arbitrary destination is accepted.

```mermaid
sequenceDiagram
    actor Owner
    participant App as Companion
    participant CLI as Bundled omnictl
    participant Omni
    Owner->>App: Confirm S3 update and temporary key
    App->>App: Check review and revalidate origin
    App->>CLI: Private resource file and key in child environment
    CLI->>Omni: Apply EtcdBackupS3Config over TLS
    Omni-->>CLI: API result
    CLI-->>App: Exit status
    App->>App: Drop temp directory and record success
    Omni->>App: Later signed cluster snapshot
```

The child receives an isolated environment and a private temporary home. Suppress output and limit execution to 35 seconds. A failed connection or timeout can leave an uncertain result. Inspect Omni before repeating. After an abrupt process termination check for private leftover `.omni-api-*` directories in appdata. Companion never restarts Omni.

- `POST /api/omni/backup`

## Implementation

- Implementation [server/integration/omni_backup/mod.rs](../../../../../server/integration/omni_backup/mod.rs)

## Acceptance scenario

Reject an unconfirmed operation and a stale review. Verify that an accepted update still requires a new upload for the expected cluster.
