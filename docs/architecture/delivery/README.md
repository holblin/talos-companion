[Architecture](../README.md)

# Build and operations

## Contract

The image, public template bundle and host provisioning helper have separate release and trust boundaries.

```mermaid
flowchart LR
    n0["Build"] --> n1["Verification"] --> n2["Release"]
    n2 --> n3["Unraid"]
    n2 --> n4["Compose"]
    n5["Owner provisioning"] --> n6["Omni"]
```

## Modules

- [Build pipeline](build/README.md) — Reproduce the frontend and executable from pinned inputs before assembling the runtime image.
- [Deployment and publishing](operations/README.md) — Publishing and host changes require explicit operator action.
- [Verification portfolio](verification/README.md) — Select suites by changed boundary.
