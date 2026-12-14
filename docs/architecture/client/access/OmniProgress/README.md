[Access and Omni workflows](../README.md)

# Omni setup progress

## Contract

Show one ordered progress chart with a current-step announcement and a check mark for each completed step. Use the same labels in narrow and wide layouts. Keep explicit consent for a new issuer, a trust certificate, a replacement file and the S3 update.

```mermaid
flowchart LR
    Access --> Connect --> Review --> Restart
    Configure --> Start
    Restart --> Login{Reachable and signed in?}
    Start --> Login
    Login -->|Yes| Backups
    Backups -->|API accepted| Verify
    Backups -->|Manual setup| Verify
    Verify -->|Matching signed receipt| Complete
    Verify -->|Other cluster| Verify
```

Existing installs begin with verified access. Passing network checks advances to Review. A reviewed export or overlay starts Restart. New installs begin at Configure and generation starts Start. Both paths require a successful reachability probe and owner-confirmed login. Cluster selection alone cannot complete any step. A signed upload for the expected cluster completes setup even if the owner applied S3 manually. Retrieval and restore rehearsal remain independent recovery checks.

## Implementation

- Implementation [client/access/OmniProgress/index.tsx](../../../../../client/access/OmniProgress/index.tsx)

## Acceptance scenario

Resume at Restart after reopening an exported review. A failed probe returns the owner to the restart check. Verify that receipt for a different cluster cannot finish the chart. Confirm that the current list item uses `aria-current="step"` and completion is announced without relying on color.
