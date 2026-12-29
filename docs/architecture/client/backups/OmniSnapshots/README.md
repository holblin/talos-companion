[Architecture](../../../README.md) / [Recovery workspace](../README.md)

# Omni snapshots

## Contract

Combine the supplied local archives with the admin snapshot inventory. Keep downloads available while evidence loads or fails. Expand a snapshot to check membership or edit its cluster label. Display the optional local name, decimal size, snapshot time and container path. A name changes only the installation's display label. Clear it to revert to the UUID. Omni supplies the UUID in the key. It does not supply a friendly name.

```mermaid
flowchart LR
    Receiver[Regular snapshot files] --> Report[Admin evidence report]
    Labels[Local cluster names] --> Report
    Archive[Latest completed archive per destination] --> Match{Same key, size and modification time?}
    Match -->|Yes and copy eligible| Report
    Report --> History[Backup history]
    Files[Local encrypted archives] --> History
```

## Acceptance

A received file appears before any archive exists. Show its exact bytes on hover. A copy requires a matching inventory entry in the latest successful archive for a current destination. Exclude a missing local file. Older archives without an inventory cannot establish membership. A transfer record cannot establish continued remote availability or a successful restore.

## Implementation

- Implementation [client/backups/OmniSnapshots/index.tsx](../../../../../client/backups/OmniSnapshots/index.tsx)
- [Component checks](../../../../../delivery/verification/vitest/recoveryEvidence.test.tsx)
