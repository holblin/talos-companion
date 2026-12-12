[Architecture](../../../README.md) / [Recovery workspace](../README.md)

# Recovery summary

## Contract

Derive the latest local recovery date from names independently of list order. Distinguish loading, empty and available lists. Report scheduling and external destination configuration separately from proof of successful transfer.

```mermaid
flowchart LR
    n0["Local file list"] --> n1["Newest parsed date"] --> n2["Summary"]
    n3["Schedule"] --> n2
    n4["Configured destinations"] --> n2 --> n5["Management links"]
```

## Implementation

- Implementation [web/src/client/backups/RecoveryReadiness/index.tsx](../../../../../web/src/client/backups/RecoveryReadiness/index.tsx)

**Related modules** · [Destination and frequency controls](../BackupSetup/README.md) · [Backup display values](../backupPresentation/README.md) · [Shared layout styles](../../components/layout/README.md) · [Archive creation and restore](../../../server/storage/backup/README.md)

## Acceptance scenario

Reverse the input list and expect the same newest file. Configure a remote target without any local files and retain the empty-file warning.

**Related tests** · [recoveryReadiness.test.tsx](../../../../../web/delivery/verification/vitest/recoveryReadiness.test.tsx)
