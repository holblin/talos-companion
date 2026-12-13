[Architecture](../../../README.md) / [Deployment and publishing](../README.md)

# Owner provisioning helper

## Contract

Run separately as the Unraid owner after checking the helper image tag on Docker Hub. Linux Compose installation requires no helper. Require initialized Companion state and dedicated mount paths. Validate LAN address and selected profile before prepare, apply or renew. The service has no host orchestration role.

```mermaid
flowchart LR
    n0["Initialized Unraid and published image"] --> n1["Validate managed directory"] --> n2["Prepare profile"] --> n3["Apply migration"]
    n4["Managed certificates"] --> n5["Renew"]
```

## Implementation

- Implementation [delivery/operations/provision/home-setup.sh](../../../../../delivery/operations/provision/home-setup.sh)

**Related modules** · [Omni configuration lifecycle](../../../server/integration/omni/README.md) · [Container runtime](../../build/image/README.md)

## Acceptance scenario

Run bash -n delivery/operations/provision/home-setup.sh. In an isolated host fixture verify rejection of a nonempty unmarked tree before testing the selected profile.
