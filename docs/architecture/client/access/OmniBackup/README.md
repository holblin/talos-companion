[Parent](../README.md)

# Backup authorization

## Contract

After a successful probe and owner-confirmed login, link to /settings/backups at the reviewed Omni browser origin. Show the Companion issuer, bucket omni, region us-east-1, masked copy controls for both S3 credentials and an empty Session Token instruction. Opening the link or copying a value sends no credentials to Omni. The owner saves in Omni. Under Advanced, show the reviewed API target and require a masked temporary key and explicit approval. Clear the key on collapse. Clear the key on submit. Keep it out of query and mutation caches. Keep the manual download available. Acceptance from Omni and receipt of a signed snapshot are separate outcomes.

```mermaid
flowchart LR
    Check[Reachable] --> Login[Owner confirms login]
    Login --> Browser[Open Omni Backup Storage] --> Save[Save in Omni or keep matching settings] --> Receipt
    Login --> Advanced[Advanced] --> Confirm[Review addresses and supply key]
    Confirm --> Apply[Apply backup settings] --> Result{Accepted?}
    Result -->|Yes| Receipt[Trigger and verify snapshot]
    Result -->|Unknown| Inspect[Inspect Omni before retry]
```

## Implementation

- Implementation [client/access/OmniBackup/index.tsx](../../../../../client/access/OmniBackup/index.tsx)

## Acceptance scenario

Reject an unconfirmed operation and a stale review. Verify that an accepted update still requires a new upload for the expected cluster.
