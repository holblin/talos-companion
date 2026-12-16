[Architecture](../../../README.md) / [Parent subsystem](../README.md)

# Omni recovery checks

## Contract

Keep new bootstrap and existing installation repair separate. After configuration, show the current registration and probe result alongside three dated owner confirmations. Let the owner select the cluster UUID. Only an observed upload for that cluster in the current review can complete the receipt milestone.

```mermaid
flowchart TB
    New[Generate new YAML] --> Review[Start configuration review]
    Existing[Export reviewed YAML or apply overlay] --> Review
    Review --> Login[Owner confirms sign-in] --> Probe[Check reachability if needed]
    Probe -->|Reachable| Backup[Save in Omni Backup Storage] --> Upload
    Probe -->|Advanced| Apply[Authorize Companion to apply S3 settings] --> Upload
    Review --> Upload[Observe successful signed snapshot]
    Upload --> Match{Expected cluster?}
    Match -->|Yes| Receipt[Show observed receipt time]
    Match -->|No| Pending[Continue waiting]
    Review --> Owner[Owner confirms login, retrieval and drill]
    Changed[Issuer or callback changed] --> Reset[Invalidate previous review]
```

Login confirmation starts the reachability check when needed. While the checks page is open and the chosen cluster has no receipt, refresh the evidence every five seconds. The reachability check uses the saved origin. A probe cannot confirm a browser session or a path from Omni to S3. The owner can remove a confirmation. Stale review IDs must fail. See the [evidence API](../../../server/storage/evidence/README.md).

## Implementation

- Implementation [client/access/OmniMilestones/index.tsx](../../../../../client/access/OmniMilestones/index.tsx)

## Acceptance scenario

Simulate an available Omni endpoint and an upload for another UUID. The expected cluster must remain pending when the owner confirms login. See [component checks](../../../../../delivery/verification/vitest/recoveryEvidence.test.tsx).
