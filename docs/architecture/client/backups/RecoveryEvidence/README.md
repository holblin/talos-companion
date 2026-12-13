[Architecture](../../../README.md) / [Parent subsystem](../README.md)

# Snapshot freshness and copy verification

## Contract

Show administrators a summary on Overview and a per-cluster view in Backups. Combine current snapshot names, signed receipt history, expected cluster and the latest successful archive for each recorded destination. Use server time. Show missing, stale or within limit for every cluster and copy. Do not infer successful transfer from configured storage.

```mermaid
flowchart LR
    Report[Evidence API] --> Summary[Overview warnings]
    Report --> Clusters[Cluster and copy dates]
    Age[Owner age limit] --> Clusters
    Owner[Retrieved encrypted file] --> Compare[Stream for digest comparison]
    Compare -->|Match| Report
    Compare -->|Mismatch| Error[Keep prior evidence and show error]
```

Refresh on entry, explicit request, administrator query invalidation and one-minute polling while active. Keep current attempts, previous successes and byte matches separate. For a manual off-host download, compare against the local archive. The owner must independently establish the file’s origin. See the [server contract](../../../server/storage/evidence/README.md).

## Implementation

- Implementation [client/backups/RecoveryEvidence/index.tsx](../../../../../client/backups/RecoveryEvidence/index.tsx)

## Acceptance scenario

Use a fresh archive containing an old snapshot and a failed scheduled copy. The old cluster must still be stale, and the last completed file must remain visible. Remove the recorded local file and refresh. Both Overview and Backups must warn that the file is missing even if all snapshot dates are recent. See [component checks](../../../../../delivery/verification/vitest/recoveryEvidence.test.tsx).
