[Architecture](../../../README.md) / [Access and Omni workflows](../README.md)

# Access and Omni page selection

## Contract

Load the shared access catalog and distinguish public URL administration from configuring Omni. Provide separate bootstrap and existing-installation workflows. Resume the current review when available. Otherwise open existing setup with the verified active address or sole verified option preselected. Always recheck it on Continue and require consent before an issuer change. Keep new-instance setup available.

```mermaid
flowchart TD
    n0["Access catalog"] --> n1["Companion access"]
    n1 --> n5["Public URLs and network rehearsal"]
    n0 --> n2["Omni configuration"] --> Current{Current review?}
    Current -->|Yes| Resume[Resume at saved step]
    Current -->|No| n3["Existing installation"]
    n2 --> n4["New installation"]
```

## Implementation

- Implementation [client/access/AccessPages/index.tsx](../../../../../client/access/AccessPages/index.tsx)

**Related modules** · [Document section](../../components/Panel/README.md) · [Public URL administration](../PublicUrls/README.md) · [Shared layout styles](../../components/layout/README.md) · [JSON transport](../../shell/api/README.md) · [Mutation feedback](../../shell/useTask/README.md) · [Verification retry policy](../verifyCompanion/README.md) · [Connection and repair workflow](../OmniSetup/README.md) · [Contextual disclosure](../../components/ContextHelp/README.md) · [New Omni configuration](../OmniBootstrap/README.md) · [HTTPS access and issuer selection](../../../server/access/companion_setup/README.md) · [Omni configuration lifecycle](../../../server/integration/omni/README.md) · [Connector control protocol](../../../server/access/connections/README.md)

## Acceptance scenario

Load a catalog with no verified URL and check prerequisites. Confirm that [network repair](../NetworkRepair/README.md) remains available without a working provider. Switch between new and existing modes and ensure each sends only its own configuration fields.

**Related tests** · [frontend.test.tsx](../../../../../delivery/verification/vitest/frontend.test.tsx) · [omni.test.tsx](../../../../../delivery/verification/vitest/omni.test.tsx)
