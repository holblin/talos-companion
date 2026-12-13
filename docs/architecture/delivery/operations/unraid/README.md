[Architecture](../../../README.md) / [Deployment and publishing](../README.md)

# Unraid template distribution

## Contract

Generate a template-only bundle for Companion and Omni with the requested repository and Docker Hub namespace. Pin the generated XML and guide to the release version. Keep the source template local. Confirm the tag exists before copying the bundle downstream. Keep setup in the wizard. Treat the separate public checkout as a downstream publication target.

```mermaid
flowchart LR
    n0["Template inputs"] --> n1["Namespace and package version"] --> n2["Staged bundle"] --> n3["Public template repository"]
```

## Implementation

- Implementation [delivery/operations/unraid/prepare-unraid.ps1](../../../../../delivery/operations/unraid/prepare-unraid.ps1)
- Implementation [deploy/unraid/talos-companion.xml](../../../../../deploy/unraid/talos-companion.xml)
- Implementation [deploy/unraid/omni.xml](../../../../../deploy/unraid/omni.xml)
- Implementation [deploy/unraid/icon.svg](../../../../../deploy/unraid/icon.svg)
- Implementation [deploy/unraid/omni-config.example.yaml](../../../../../deploy/unraid/omni-config.example.yaml)
- Implementation [deploy/unraid/omni-install.md](../../../../../deploy/unraid/omni-install.md)

**Related modules** · [Container runtime](../../build/image/README.md) · [Image release](../release/README.md)

## Acceptance scenario

Generate into a disposable output directory and inspect image references, icon URLs and the example config. Exclude installation state and credentials.

**Related tests** · [docker-interface.mjs](../../../../../delivery/verification/http/docker-interface.mjs)
