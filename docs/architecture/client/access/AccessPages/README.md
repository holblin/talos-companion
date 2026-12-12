[Architecture](../../../README.md) / [Access and Omni workflows](../README.md)

# Access and Omni page selection

## Contract

Load the shared access catalog and distinguish public URL administration from configuring Omni. Provide separate bootstrap and existing-installation workflows. Use saved access information when preparing an existing configuration.

```mermaid
flowchart TD
    n0["Access catalog"] --> n1["Companion access"]
    n0 --> n2["Omni configuration"] --> n3["Existing installation"]
    n2 --> n4["New installation"]
```

## Implementation

- Implementation [web/src/client/access/AccessPages/index.tsx](../../../../../web/src/client/access/AccessPages/index.tsx)

**Related modules** · [Document section](../../components/Panel/README.md) · [Public URL administration](../PublicUrls/README.md) · [Shared layout styles](../../components/layout/README.md) · [JSON transport](../../shell/api/README.md) · [Mutation feedback](../../shell/useTask/README.md) · [Verification retry policy](../verifyCompanion/README.md) · [Connection and repair workflow](../OmniSetup/README.md) · [Contextual disclosure](../../components/ContextHelp/README.md) · [New Omni configuration](../OmniBootstrap/README.md) · [HTTPS access and issuer selection](../../../server/access/companion_setup/README.md) · [Omni configuration lifecycle](../../../server/integration/omni/README.md) · [Connector control protocol](../../../server/access/connections/README.md)

## Acceptance scenario

Load a catalog with no verified URL and check prerequisites. Switch between new and existing modes and ensure each sends only its own configuration fields.

**Related tests** · [frontend.test.tsx](../../../../../web/delivery/verification/vitest/frontend.test.tsx) · [omni.test.tsx](../../../../../web/delivery/verification/vitest/omni.test.tsx)
