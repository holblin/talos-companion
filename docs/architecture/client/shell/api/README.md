[Architecture](../../../README.md) / [Application shell](../README.md)

# JSON transport

## Contract

Default to GET without a body and POST with a truthy body. Accept explicit methods and extra headers. Serialize JSON while allowing the browser to set multipart boundaries. Preserve HTTP status and a server error message for JSON failures.

```mermaid
flowchart LR
    n0["Path and payload"] --> n1["Request marker"] --> n2["Fetch"] --> n3["JSON decode"]
    n3 --> n4["Typed result"]
    n3 --> n5["ApiError"]
```

## Implementation

- Implementation [web/src/client/shell/api/index.ts](../../../../../web/src/client/shell/api/index.ts)

**Related modules** · [Application shell and page orchestration](../App/README.md) · [First-run workflow](../../setup/SetupWizard/README.md) · [Passphrase custody](../../setup/RecoveryPassphrase/README.md) · [Account editor](../../setup/EditAccountDialog/README.md) · [Access and Omni page selection](../../access/AccessPages/README.md) · [Public URL administration](../../access/PublicUrls/README.md) · [Connection and repair workflow](../../access/OmniSetup/README.md) · [Verification retry policy](../../access/verifyCompanion/README.md) · [New Omni configuration](../../access/OmniBootstrap/README.md) · [Destination and frequency controls](../../backups/BackupSetup/README.md)

## Acceptance scenario

Send FormData and check the boundary. Return JSON with status 403 and verify callers can branch on ApiError.status. Non-JSON responses can fail during decoding.

**Related tests** · [frontend.test.tsx](../../../../../web/delivery/verification/vitest/frontend.test.tsx) · [verifyCompanion.test.tsx](../../../../../web/delivery/verification/vitest/verifyCompanion.test.tsx)
