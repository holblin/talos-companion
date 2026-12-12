[Architecture](../../../README.md) / [Backup and recovery](../README.md)

# Retention policy

## Contract

Zero disables the corresponding pruning policy. For local and mounted copies prefer the current regular file then modification time and name. Group recognized 16-hex snapshot names per cluster and filter implausible times. Compute omissions before archive creation and remove from live storage only after commit.

```mermaid
flowchart TD
    n0["Directory scan"] --> n1["Recognized recovery names"] --> n2["Protect current file"] --> n3["Expire older copies"]
    n4["Bucket scan"] --> n5["Cluster UUID"] --> n6["Reverse timestamp"] --> n7["Expired objects and sidecars"]
```

## Implementation

- Implementation [src/server/storage/retention/mod.rs](../../../../../src/server/storage/retention/mod.rs)

**Related modules** · [Archive creation and restore](../backup/README.md) · [Network share destination](../network_backup/README.md) · [Google Drive destination](../drive/README.md)

## Acceptance scenario

Mix two clusters with a manual snapshot, multipart files and metadata. Keep the newest N per cluster, prune associated sidecars and preserve unrelated entries. Protect the just-created recovery file even under clock skew.

**Related tests** · [integration.mjs](../../../../../delivery/verification/http/integration.mjs)
