[Architecture](../../../README.md) / [Backup and recovery](../README.md)

# Network share destination

## Contract

Use native NFSv3 or SMB clients. Validate protocol-specific share and relative paths and require a successful bounded probe before saving. Omit passwords from the overview. Publish completed copies by rename before pruning.

```mermaid
flowchart TD
    n0["Share settings"] --> n1["Validate paths"] --> n2["Write read remove probe"] --> n3["Save configuration"]
    n4["Local archive"] --> n5["Temporary remote file"] --> n6["Rename"] --> n7["Retention"]
```

## Implementation

- Implementation [src/server/storage/network_backup/mod.rs](../../../../../src/server/storage/network_backup/mod.rs)

**Related modules** · [Application state](../../runtime/model/README.md) · [Setup, sessions and accounts](../../identity/auth/README.md) · [Retention policy](../retention/README.md)

**[HTTP surface](../../routes.md)**

- `POST /api/backups/network`

## Acceptance scenario

Reject an NFS export without a leading slash. Deny a probe that cannot remove its test file. Interrupt a transfer and verify the completed local archive remains available.

**Related tests** · [network-backup.mjs](../../../../../delivery/verification/http/network-backup.mjs)
