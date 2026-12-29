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

- Implementation [server/storage/retention/mod.rs](../../../../../server/storage/retention/mod.rs)

**Related modules** · [Archive creation and restore](../backup/README.md) · [Network share destination](../network_backup/README.md) · [Google Drive destination](../drive/README.md)

## Acceptance scenario

Mix two clusters with a manual snapshot, multipart files and metadata. Keep the newest N per cluster, prune associated sidecars and preserve unrelated entries. Protect the just-created recovery file even under clock skew.

**Related tests** · [integration.mjs](../../../../../delivery/verification/http/integration.mjs)

## Coordinated backups

With optional calendar retention, preserve the union of the newest archive per populated UTC day, ISO week and month up to each configured limit, always including the just-written file. Leave unknown names alone. Apply this independently at each destination. This changes neither snapshot pruning nor count-only policies.
