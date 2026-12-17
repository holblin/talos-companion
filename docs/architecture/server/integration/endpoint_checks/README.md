[Architecture](../../../README.md) / [Omni integration](../README.md)

# Endpoint verification

## Contract

Run three concurrent checks from Companion. Bind challenge proofs to service and installation with the S3 secret. Use the selected profile for Companion and S3. Select Omni transport independently from its own hostname so a LAN IP stays direct even with Tailscale Companion access. After verifying receiver identity, issue a signed ListObjects GET on /omni with the same signed identity encoding as the Omni AWS SDK. Report individual outcomes and leave omni_to_s3_verified false even on success.

```mermaid
flowchart TD
    n0["Integration"] --> Origin[Companion origin] --> n1["Companion proof"]
    n0 --> Omni[Omni hostname selects direct or tailnet transport] --> n2["Omni HTTP response"]
    Origin --> n3["S3 proof and signed ListObjects"]
    n1 --> n4["Results"]
    n2 --> n4
    n3 --> n4
```

## Implementation

- Implementation [server/integration/endpoint_checks/mod.rs](../../../../../server/integration/endpoint_checks/mod.rs)

**Related modules** · [HTTPS access and issuer selection](../../access/companion_setup/README.md) · [S3 receiver](../../storage/receiver/README.md) · [Omni configuration lifecycle](../omni/README.md)

**[HTTP surface](../../routes.md)**

- `GET /api/omni/identity`
- `POST /api/omni/check`

## Acceptance scenario

Replay a valid S3 proof for Companion or change the challenge and expect rejection. A green Omni HTTP check still requires an actual sign-in and an Omni-originated backup.

**Related tests** · [companion-setup.mjs](../../../../../delivery/verification/http/companion-setup.mjs) · [integration.mjs](../../../../../delivery/verification/http/integration.mjs)
