[Architecture](../../../README.md) / [Recovery workspace](../README.md)

# Backup display values

## Contract

Parse ten-digit Unix seconds from generated recovery names. Represent unknown times as null. Convert intervals to familiar units and map drive and network explicitly, with local storage as the fallback.

```mermaid
flowchart TD
    n0["Server filename"] --> n1["Timestamp parser"] --> n2["Localized date"]
    n3["Unknown name"] --> n4["Unavailable label"]
    n5["Interval"] --> n6["Frequency label"]
    n7["Destination"] --> n8["Storage label"]
```

## Implementation

- Implementation [web/src/client/backups/backupPresentation/index.ts](../../../../../web/src/client/backups/backupPresentation/index.ts)

**Related modules** · [Application shell and page orchestration](../../shell/App/README.md) · [Recovery file table](../BackupTable/README.md) · [Recovery summary](../RecoveryReadiness/README.md)

## Acceptance scenario

Supply an imported name and verify that no date is invented. Exercise hourly, daily, weekly and arbitrary intervals.

**Related tests** · [backupPresentation.test.tsx](../../../../../web/delivery/verification/vitest/backupPresentation.test.tsx)
