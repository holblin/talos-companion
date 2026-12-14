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
    n4 --> Origin[Verified Companion address]
    Origin --> Import[Import primary YAML] --> Review[Automatic preview on upload] --> Consent[Owner approves] --> Save[Verify and save network] --> Download[Download full YAML and register callback] --> Owner[Owner replaces file and restarts Omni]
    Origin --> Identity[Companion identity check]
    Origin --> S3[Backup receiver check]
    n5["Existing configuration"] --> n6["Discovery"] --> n7["Plan"]
    Address[Omni HTTPS address] --> Fetch[Identify supplied root CA or self-signed server certificate]
    Fetch --> Compare{Owner verified SHA-256?}
    Compare -->|Yes| Field[Public trust certificate]
    Compare -->|No| Discard[Discard preview]
    File[Select or paste public PEM] --> Field
    Field --> Continue[Verify location before saving]
```

For existing Omni, display the certificate field alongside the address. A pending fingerprint comparison blocks Continue. Changing the address clears the draft and preview. A local file must contain one public PEM certificate of at most 32 KiB. Reject private keys before submission. See the [owner procedure](../../../../omni.md).

Display the selected Companion URL as the backup receiver. Use it for checks, saving and plan requests even if a cached response includes a legacy S3 address. Only the advertised Omni address is editable in manual settings.

## Implementation

- Implementation [client/access/OmniSetup/index.tsx](../../../../../client/access/OmniSetup/index.tsx)

**Related modules** · [YAML download transport](../omniDownloads/README.md) · [Document section](../../components/Panel/README.md) · [Shared layout styles](../../components/layout/README.md) · [Single file selection](../../components/FilePicker/README.md) · [Mutation feedback](../../shell/useTask/README.md) · [JSON transport](../../shell/api/README.md) · [Verification retry policy](../verifyCompanion/README.md) · [Omni identity provider](../../../server/identity/oidc/README.md) · [HTTPS access and issuer selection](../../../server/access/companion_setup/README.md) · [Omni configuration lifecycle](../../../server/integration/omni/README.md) · [Connector control protocol](../../../server/access/connections/README.md) · [Endpoint verification](../../../server/integration/endpoint_checks/README.md)

## Acceptance scenario

Cancel during authorization and ignore late results. Retry delayed DNS without starting a second authorization. Inspect the plan before committing a repair.

**Related tests** · [connections.mjs](../../../../../delivery/verification/http/connections.mjs) · [omni.test.tsx](../../../../../delivery/verification/vitest/omni.test.tsx)
