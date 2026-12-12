[Architecture](../../../README.md) / [Application shell](../README.md)

# Mutation feedback

## Contract

Wrap an async action in a mutation. Expose busy state and setters for notice and error. Route failures through the selected presentation and consume the rejected promise in work.

```mermaid
flowchart LR
    n0["Action"] --> n1["Reset feedback"] --> n2["Pending"] --> n3["Success"]
    n2 --> n4["Failure"] --> n5["Toast or inline error"]
```

## Implementation

- Implementation [web/src/client/shell/useTask/index.ts](../../../../../web/src/client/shell/useTask/index.ts)

**Related modules** · [Application shell and page orchestration](../App/README.md) · [First-run workflow](../../setup/SetupWizard/README.md) · [Passphrase custody](../../setup/RecoveryPassphrase/README.md) · [Account editor](../../setup/EditAccountDialog/README.md) · [Access and Omni page selection](../../access/AccessPages/README.md) · [Public URL administration](../../access/PublicUrls/README.md) · [Connection and repair workflow](../../access/OmniSetup/README.md) · [New Omni configuration](../../access/OmniBootstrap/README.md) · [Destination and frequency controls](../../backups/BackupSetup/README.md)

## Acceptance scenario

Start with an old notice, then fail a new task. Expect the notice cleared, busy reset and one failure channel. Callers cannot infer success from work resolving.

**Related tests** · [frontend.test.tsx](../../../../../web/delivery/verification/vitest/frontend.test.tsx)
