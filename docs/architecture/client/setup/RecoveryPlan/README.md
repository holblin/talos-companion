[Architecture](../../../README.md) / [Setup and account forms](../README.md)

# Offline recovery checklist

## Contract

Offer the same worksheet on [Ready](../SetupWizard/README.md) and to signed-in administrators after changes. Print a separate document or download plain text for any offline editor. Neither path copies the application DOM, calls a service or saves answers in Companion. Include only the HTTP(S) issuer origin, a recognized release number, a fixed destination label and the preparation date. Leave unknown values blank.

Owners complete references offline and store the sheet outside the host. They must verify physical independence, archive access and all external [recovery material](../../../server/storage/storage.md). A configured destination proves no transfer. Keep offline images, restore guides and local DNS and HTTPS details accessible without the cluster or original router. Ordinary Docker with local HTTPS needs no remote access provider.

```mermaid
flowchart TD
    Ready[First-run Ready screen] --> Sheet[Allowlisted worksheet fields]
    Backups[Administrator Backups page] --> Sheet
    Sheet --> Print[Isolated print document]
    Sheet --> Download[Offline text file]
    Print --> Drill[Owner records independent access and drill results]
    Download --> Drill
```

## Implementation

- Implementation [client/setup/RecoveryPlan/index.tsx](../../../../../client/setup/RecoveryPlan/index.tsx)

## Acceptance scenario

With the original host and cluster offline, use the sheet on an isolated network to retrieve the archive, restore Companion and Omni, and query the recovered Kubernetes API. Record elapsed time, newest recovered snapshot and every missing dependency. Revise and replace the off-host sheet after the drill.

**Related tests** · [recoveryPlan.test.tsx](../../../../../delivery/verification/vitest/recoveryPlan.test.tsx)
