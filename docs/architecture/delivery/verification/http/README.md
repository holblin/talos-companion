[Architecture](../../../README.md) / [Verification portfolio](../README.md)

# Service integration suite

## Contract

Use the Node test harness and isolated data to exercise the built service. Keep the schema fixture pinned and review its provenance when changing Omni versions. The Docker interface suite checks the deployment interface and release pins. CI requires the generated XML and guide, and release runs supply the requested version and namespace.

```mermaid
flowchart LR
    n0["Built executable"] --> n1["Isolated test instance"] --> n2["HTTP and S3 assertions"]
    n5["Manifest versions"] --> n6["Check docs, Compose, helper and bundle"]
    n3["Pinned Omni schema"] --> n4["Configuration assertions"]
```

## Implementation

- Implementation [delivery/verification/http/evidence.mjs](../../../../../delivery/verification/http/evidence.mjs)
- Implementation [delivery/verification/http/accounts.mjs](../../../../../delivery/verification/http/accounts.mjs)
- Implementation [delivery/verification/http/companion-setup.mjs](../../../../../delivery/verification/http/companion-setup.mjs)
- Implementation [delivery/verification/http/connections.mjs](../../../../../delivery/verification/http/connections.mjs)
- Implementation [delivery/verification/http/docker-interface.mjs](../../../../../delivery/verification/http/docker-interface.mjs)
- Implementation [delivery/verification/http/fixtures/README.md](../../../../../delivery/verification/http/fixtures/README.md)
- Implementation [delivery/verification/http/fixtures/omni-v1.13.2-schema.json](../../../../../delivery/verification/http/fixtures/omni-v1.13.2-schema.json)
- Implementation [delivery/verification/http/helpers.mjs](../../../../../delivery/verification/http/helpers.mjs)
- Implementation [delivery/verification/http/integration.mjs](../../../../../delivery/verification/http/integration.mjs)
- Implementation [delivery/verification/http/network-backup.mjs](../../../../../delivery/verification/http/network-backup.mjs)
- Implementation [delivery/verification/http/omni-bootstrap.mjs](../../../../../delivery/verification/http/omni-bootstrap.mjs)
- Implementation [delivery/verification/http/public-urls.mjs](../../../../../delivery/verification/http/public-urls.mjs)
- Implementation [delivery/verification/http/recovery.mjs](../../../../../delivery/verification/http/recovery.mjs)
- Implementation [delivery/verification/http/streaming.mjs](../../../../../delivery/verification/http/streaming.mjs)

**Related modules** · [Toolchain and Rust build](../../build/build/README.md)

## Acceptance scenario

Run `mise run web:build` before `mise run test` on a clean checkout. The HTTPS setup test uses the served frontend root as its stand-in Omni endpoint, so the compiled index must exist before the probe runs. Review the explicit test list in mise when adding a file. Include failure responses and restart or restore cases for durable changes.

**Related tests** · [integration.mjs](../../../../../delivery/verification/http/integration.mjs) · [streaming.mjs](../../../../../delivery/verification/http/streaming.mjs)
