[Architecture](../../README.md) / [Build and operations](../README.md)

# Deployment and publishing

## Contract

Publishing and host changes require explicit operator action. See [publishing](../../../publishing.md), [both installation paths](../../../../README.md#install-companion) and [Unraid installation](../../../unraid.md).

```mermaid
flowchart LR
    n0["CI"] --> n1["Release"] --> n2["Docker Hub"] --> n3["Unraid"]
    n4["Template generator"] --> n3
    n2 --> n7["Linux Compose"]
    n7 --> n8["First-run checklist"]
    n3 --> n8
    n8 --> n9["Sign in, export and restore in isolation"]
    n3 --> n5["Optional owner helper after setup"] --> n6["Host configuration"]
```

## Modules

- [Unraid template distribution](unraid/README.md) — Generate a template-only bundle for Companion and Omni with the requested repository and Docker Hub namespace.
- [Owner provisioning helper](provision/README.md) — Run separately as the Unraid owner.
- [Continuous verification](ci/README.md) — Check secrets, template generation, shell syntax, web and Rust builds, tests and connector variants.
- [Image release](release/README.md) — Serialize manual releases.

- [Offline Omni capture](omni-capture/README.md)
