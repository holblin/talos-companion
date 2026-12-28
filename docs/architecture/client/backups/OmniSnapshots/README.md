[Architecture](../../../README.md) / [Recovery workspace](../README.md)

# Omni snapshots

## Contract

Show admins the recognized files currently stored in the Omni bucket, grouped by UUID and newest first. Display the optional local name, decimal size, snapshot time and container path. A name changes only the installation's display label. Clear it to revert to the UUID. Omni supplies the UUID in the key. It does not supply a friendly name.

```mermaid
flowchart LR
    Receiver[Regular snapshot files] --> Report[Admin evidence report]
    Labels[Local cluster names] --> Report
    Archive[Latest completed archive per destination] --> Match{Same key, size and modification time?}
    Match -->|Yes and copy eligible| Report
    Report --> Inventory[Omni snapshots]
    Inventory -->|Create local backup| History[Encrypted recovery files]
```

## Acceptance

A received file appears before any archive exists. Show its exact bytes on hover. A copy requires a matching inventory entry in the latest successful archive for a current destination. Exclude a missing local file. Older archives without an inventory cannot establish membership. A transfer record cannot establish continued remote availability or a successful restore.

## Implementation

- Implementation [client/backups/OmniSnapshots/index.tsx](../../../../../client/backups/OmniSnapshots/index.tsx)
- [Component checks](../../../../../delivery/verification/vitest/recoveryEvidence.test.tsx)
