[Architecture](../../README.md) / [Browser application](../README.md)

# Recovery workspace

## Contract

The list represents local archives. Neither a configured destination nor a recent file proves off-site recovery.

```mermaid
flowchart TD
    n0["Overview"] --> n1["Readiness"]
    n2["File list"] --> n1
    n2 --> n3["Backup table"]
    n4["Presentation helpers"] --> n3
    n4 --> n1
    n5["Destination forms"] --> n6["Settings"]
```

## Modules

- [Destination and frequency controls](BackupSetup/README.md) — Collect destination-specific settings, expose connection actions and present the backup interval.
- [Recovery file table](BackupTable/README.md) — Render server file names, dates and sizes with sortable data columns.
- [Backup display values](backupPresentation/README.md) — Parse ten-digit Unix seconds from generated recovery names.
- [Recovery summary](RecoveryReadiness/README.md) — Derive the latest local recovery date from names independently of list order.
