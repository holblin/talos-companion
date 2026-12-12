[Architecture](../../README.md) / [Build and operations](../README.md)

# Build pipeline

## Contract

Reproduce the frontend and executable from pinned inputs before assembling the runtime image.

```mermaid
flowchart LR
    n0["Toolchain"] --> n1["Rust executable"] --> n2["Container"]
    n0 --> n3["Frontend bundle"] --> n2
    n4["Connector assets"] --> n2
```

## Modules

- [Toolchain and Rust build](build/README.md) — Use mise tasks to coordinate locked Cargo builds, web dependencies and checks.
- [Frontend compilation](web-build/README.md) — Install pinned dependencies.
- [Container runtime](image/README.md) — Build the Linux musl binary and static web assets.
