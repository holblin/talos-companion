[Parent](../README.md)

# Backup authorization

## Contract

Show the reviewed Omni API origin and the Companion issuer as the receiver. Require a successful probe, owner-confirmed login, masked temporary key and explicit approval. Clear the key on submit. Keep it out of query and mutation caches. Keep the manual download available. Acceptance from Omni and receipt of a signed snapshot are separate outcomes.

```mermaid
flowchart LR
    Check[Reachable] --> Login[Owner confirms login] --> Confirm[Review addresses and supply key]
    Confirm --> Apply[Apply backup settings] --> Result{Accepted?}
    Result -->|Yes| Receipt[Trigger and verify snapshot]
    Result -->|Unknown| Inspect[Inspect Omni before retry]
```

## Implementation

- Implementation [client/access/OmniBackup/index.tsx](../../../../../client/access/OmniBackup/index.tsx)

## Acceptance scenario

Reject an unconfirmed operation and a stale review. Verify that an accepted update still requires a new upload for the expected cluster.
