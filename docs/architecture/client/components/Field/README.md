[Architecture](../../../README.md) / [Shared UI primitives](../README.md)

# Form field adapter

## Contract

Map labels, required state and descriptions to Spectrum controls. Convert numeric bounds and step for NumberField and disable wheel changes. Preserve string values for text consumers.

```mermaid
flowchart LR
    n0["Field props"] --> n1["NumberField"] --> n2["String callback"]
    n0 --> n3["TextField"] --> n2
```

## Implementation

- Implementation [web/src/client/components/Field/index.tsx](../../../../../web/src/client/components/Field/index.tsx)

**Related modules** · [Application shell and page orchestration](../../shell/App/README.md) · [First-run workflow](../../setup/SetupWizard/README.md) · [Account editor](../../setup/EditAccountDialog/README.md) · [Public URL administration](../../access/PublicUrls/README.md) · [New Omni configuration](../../access/OmniBootstrap/README.md) · [Destination and frequency controls](../../backups/BackupSetup/README.md)

## Acceptance scenario

Use zero and a minimum bound in a numeric field. Ensure the callback yields a string and scrolling does not alter the value.

**Related tests** · [frontend.test.tsx](../../../../../web/delivery/verification/vitest/frontend.test.tsx)
