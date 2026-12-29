[Architecture](../../../README.md) / [Backup and recovery](../README.md)

# Archive creation and restore

## Contract

Serialize creation with the backup lock. Hold exclusive IO through archiving and received-snapshot pruning. Stream state, config, retained receiver entries and vault through the format writer. Return the local name and warnings on later copy or pruning errors. Restore only on first run. Validate paths, entry kinds, duplicates, config and users before swapping. Preserve the first admin ID on override.

```mermaid
flowchart TD
    n0["Manual or scheduled"] --> n1["Serialize"] --> n2["Snapshot inputs"] --> n3["Commit local file"]
    n3 --> n4["Prune snapshots"]
    n3 --> n5["Copy to destination"] --> n6["Local retention"]
    n7["Restore upload"] --> n8["Decrypt and stage"] --> n9["Swap trees"] --> n10["Commit state"]
```

The committed file records its byte length, SHA-256 and latest archived snapshot time per cluster in [recovery evidence](../evidence/README.md). A completed transfer with a pruning warning counts as a copy. A failed transfer preserves the previous success. Scheduled and manual attempts use the same path.

## Implementation

- Implementation [server/storage/backup/mod.rs](../../../../../server/storage/backup/mod.rs)

**Related modules** · [Application state](../../runtime/model/README.md) · [Recovery envelope](../backup_format/README.md) · [Retention policy](../retention/README.md) · [Google Drive destination](../drive/README.md) · [Network share destination](../network_backup/README.md) · [Backup schedule](../settings/README.md) · [Owner recovery](../../identity/recovery/README.md)

**[HTTP surface](../../routes.md)**

- `POST /api/restore`
- `GET /api/backups`
- `POST /api/backups`
- `POST /api/backups/mounted/check`
- `GET /api/backups/{name}`

## Acceptance scenario

Corrupt the encrypted tail and verify setup remains available. For a valid archive swap receiver, vault and config before persisting state. On commit error reverse completed swaps. Test a failed remote transfer independently and confirm local download still works.

**Related tests** · [integration.mjs](../../../../../delivery/verification/http/integration.mjs) · [network-backup.mjs](../../../../../delivery/verification/http/network-backup.mjs) · [streaming.mjs](../../../../../delivery/verification/http/streaming.mjs)

## Coordinated backups

The coordinator passes a required set of fresh signed object keys and metadata. Before commit the writer checks these against retained files under the exclusive receiver lock. A successful cold capture is streamed as an opaque vault TAR inside the encrypted archive. Restore stages it without extracting host files. Explicit API exports through POST /api/backups still archive existing state only.
