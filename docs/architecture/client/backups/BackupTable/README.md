[Architecture](../../../README.md) / [Recovery workspace](../README.md)

# Recovery file table

## Contract

Order snapshots and archives by descending timestamp, placing undated imports last. Each disclosure shows a location and exact byte count. Keep actions associated with their row and use the backup endpoint for downloads.

```mermaid
flowchart LR
    n0["Archives and snapshots"] --> n1["Chronological list"] --> n2["Details"]
    n1 --> n3["Archive download"]
```

## Implementation

- Implementation [client/backups/BackupTable/index.tsx](../../../../../client/backups/BackupTable/index.tsx)

**Related modules** · [Shared layout styles](../../components/layout/README.md) · [Backup display values](../backupPresentation/README.md) · [Omni snapshots](../OmniSnapshots/README.md) · [Archive creation and restore](../../../server/storage/backup/README.md)

## Acceptance scenario

Place a snapshot between two archives. Confirm only archives have downloads, the URL identifies the displayed file and the undated import follows all dated rows.

**Related tests** · [backupTable.test.tsx](../../../../../delivery/verification/vitest/backupTable.test.tsx)
