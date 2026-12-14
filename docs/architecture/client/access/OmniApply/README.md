[Parent](../README.md)

# Review and confirm live changes

## Contract

Show the live option after network verification on a helper-equipped host. Bind the review to the selected settings. Show the provider, advertised address, callback, S3 consequences and changed paths. Require both a masked temporary key and explicit consent. Clear them on submission and require a new review after failure. Never retry a mutation automatically.

```mermaid
flowchart LR
    Checks --> Review --> Diff --> Consent{Key and consent?}
    Consent -->|Yes| Apply --> Result
    Result -->|Failure| Review
    Result -->|Success| Verify[Private login and real backup]
```

## Implementation

- Implementation [client/access/OmniApply/index.tsx](../../../../../client/access/OmniApply/index.tsx)

## Acceptance scenario

Verify preview without mutation. Reject a changed revision or unapproved operation before updating Omni.
