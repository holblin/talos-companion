[Architecture](../../README.md) / [Browser application](../README.md)

# Recovery workspace

## Contract

Backup history combines received Omni snapshots and local encrypted archives in one newest-first list. Neither a configured destination nor a recent file proves off-site recovery.

```mermaid
flowchart TD
    n0["Overview"] --> n1["Readiness"]
    n2["File list"] --> n1
    n2 --> n3["Backup history"]
    n4["Presentation helpers"] --> n3
    n4 --> n1
    n5["Destination forms"] --> n6["Settings"]
    n7["Evidence report"] --> n1
    Plan[Backup plan] --> Run[Back up now]
    Run --> n7
    n7 --> n3
    n7 --> n8["Compare retrieved file"]
```

## Modules

- [Omni snapshots](OmniSnapshots/README.md) lists received objects and archive membership.

- [Snapshot freshness and readback](RecoveryEvidence/README.md) — Compare the age of each snapshot and verify retrieved bytes.
- [Destination and frequency controls](BackupSetup/README.md) — Collect destination-specific settings, expose connection actions and present the backup interval.
- [Recovery file table](BackupTable/README.md) — Interleave both sources and expose expandable details and archive downloads.
- [Backup display values](backupPresentation/README.md) — Parse ten-digit Unix seconds from generated recovery names.
- [Recovery summary](RecoveryReadiness/README.md) — Derive the latest local recovery date from names independently of list order.

- [Backup plan](BackupPlan/README.md)
