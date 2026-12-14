[Architecture](../../../README.md) / [Build pipeline](../README.md)

# Container runtime

## Contract

Build the Linux musl binary and static web assets. Choose both connectors, cloudflare, tailscale or minimal. Support local builds and registry-only Compose with a versioned default and an explicit image override. Include the checksum-pinned official omnictl binary in every variant for the owner-approved backup update. Run with a numeric identity, read-only root and persistent writable data.

```mermaid
flowchart TD
    n0["Rust build"] --> n1["Application layer"]
    n2["Web build"] --> n1
    n3["Connector selection"] --> n4["Connector layer"] --> n5["Scratch image"]
    CLI[Checksum-pinned omnictl] --> n4
    n1 --> n5 --> n6["Writable data mount"]
    n6 --> n7["Linux Compose"] --> n9["Shared first-run checklist"]
    n6 --> n8["Unraid template"] --> n9
```

## Implementation

- Implementation [Dockerfile](../../../../../Dockerfile)
- Implementation [.dockerignore](../../../../../.dockerignore)
- Implementation [compose.yaml](../../../../../compose.yaml)
- Implementation [deploy/compose.hub.yaml](../../../../../deploy/compose.hub.yaml)
- Implementation [.env.example](../../../../../.env.example)

**Related modules** · [Toolchain and Rust build](../build/README.md) · [Frontend compilation](../web-build/README.md) · [Image inspection](../../verification/image-check/README.md)

## Acceptance scenario

Inspect each variant for unwanted binaries and start it with the documented volume ownership. Exercise the binary health probe and request the frontend. On clean Linux Compose and Unraid hosts, follow the [checklist](../../../../../README.md#first-run-checklist) through setup, login, backup and isolated restore. Linux requires no Unraid account or paths.

**Related tests** · [docker-interface.mjs](../../../../../delivery/verification/http/docker-interface.mjs)
