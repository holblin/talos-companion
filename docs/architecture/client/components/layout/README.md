[Architecture](../../../README.md) / [Shared UI primitives](../README.md)

# Shared layout styles

## Contract

Centralize responsive layout and document typography using Spectrum style macros. Compose styles through the exported helpers. Keep route selection and data fetching in consumers.

```mermaid
flowchart LR
    n0["Spectrum macros"] --> n1["Layout classes"] --> n2["Page elements"]
    n3["Document tag"] --> n4["Document class"] --> n2
```

## Implementation

- Implementation [web/src/client/components/layout/index.ts](../../../../../web/src/client/components/layout/index.ts)

**Related modules** · [Browser entry](../../shell/main/README.md) · [Route tree](../../shell/router/README.md) · [Application shell and page orchestration](../../shell/App/README.md) · [First-run workflow](../../setup/SetupWizard/README.md) · [Passphrase custody](../../setup/RecoveryPassphrase/README.md) · [Account editor](../../setup/EditAccountDialog/README.md) · [Access and Omni page selection](../../access/AccessPages/README.md) · [Public URL administration](../../access/PublicUrls/README.md) · [Connection and repair workflow](../../access/OmniSetup/README.md) · [New Omni configuration](../../access/OmniBootstrap/README.md) · [Destination and frequency controls](../../backups/BackupSetup/README.md) · [Recovery file table](../../backups/BackupTable/README.md) · [Recovery summary](../../backups/RecoveryReadiness/README.md) · [Document section](../Panel/README.md) · [Query feedback](../QueryNotice/README.md) · [Credential display](../Secret/README.md)

## Acceptance scenario

Check long labels and narrow viewports. Run the type-aware lint and production build to catch unsupported style composition.

**Related tests** · [frontend.test.tsx](../../../../../web/delivery/verification/vitest/frontend.test.tsx)
