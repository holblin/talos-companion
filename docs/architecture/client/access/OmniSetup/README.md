[Architecture](../../../README.md) / [Access and Omni workflows](../README.md)

# Connection and repair workflow

## Contract

Coordinate LAN, Cloudflare and Tailscale steps. Track the active operation, poll provider progress and support cancellation. Verify Companion before saving access. In Omni mode discover settings from supplied YAML and request a plan.

```mermaid
flowchart TD
    n0["Profile"] --> n1["Local certificate"]
    n0 --> n2["Provider authorization"] --> n3["Poll matching request"]
    n3 --> n4["Verify access"]
    n1 --> n4
    n5["Existing configuration"] --> n6["Discovery"] --> n7["Plan"]
```

## Implementation

- Implementation [web/src/client/access/OmniSetup/index.tsx](../../../../../web/src/client/access/OmniSetup/index.tsx)

**Related modules** · [YAML download transport](../omniDownloads/README.md) · [Document section](../../components/Panel/README.md) · [Shared layout styles](../../components/layout/README.md) · [Single file selection](../../components/FilePicker/README.md) · [Mutation feedback](../../shell/useTask/README.md) · [JSON transport](../../shell/api/README.md) · [Verification retry policy](../verifyCompanion/README.md) · [Omni identity provider](../../../server/identity/oidc/README.md) · [HTTPS access and issuer selection](../../../server/access/companion_setup/README.md) · [Omni configuration lifecycle](../../../server/integration/omni/README.md) · [Connector control protocol](../../../server/access/connections/README.md) · [Endpoint verification](../../../server/integration/endpoint_checks/README.md)

## Acceptance scenario

Cancel during authorization and ignore late results. Retry delayed DNS without starting a second authorization. Inspect the plan before committing a repair.

**Related tests** · [connections.mjs](../../../../../delivery/verification/http/connections.mjs) · [omni.test.tsx](../../../../../web/delivery/verification/vitest/omni.test.tsx)
