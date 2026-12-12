[Architecture](../../../README.md) / [Recovery workspace](../README.md)

# Recovery file table

## Contract

Render server file names, dates and sizes with sortable data columns. Keep actions associated with their row and use the backup endpoint for downloads.

```mermaid
flowchart LR
    n0["Backup records"] --> n1["Raw sort keys"] --> n2["Resizable table"] --> n3["File download"]
```

## Implementation

- Implementation [web/src/client/backups/BackupTable/index.tsx](../../../../../web/src/client/backups/BackupTable/index.tsx)

**Related modules** · [Shared layout styles](../../components/layout/README.md) · [Backup display values](../backupPresentation/README.md) · [Table sorting](../../components/tableSorting/README.md) · [Archive creation and restore](../../../server/storage/backup/README.md)

## Acceptance scenario

Sort by size with different digit lengths and then download the first row. Confirm the URL identifies the displayed file and an empty list has an empty state.

**Related tests** · [backupTable.test.tsx](../../../../../web/delivery/verification/vitest/backupTable.test.tsx)
