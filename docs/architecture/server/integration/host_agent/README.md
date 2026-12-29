[Omni integration](../README.md)

# Standalone Omni host process

## Contract

The Linux host runs the static binary in omni-host mode. Require explicit authorization for the chosen operations. Pin one running container ID, its exact bind mounts and the single config flag. Only the host chooses Docker commands and paths. The web container never mounts Docker control interfaces.

Accept short-lived private requests from UID 99 in a root-owned 1770 exchange. Lock the exchange, retain replay markers and original files in a root-only directory and clean up stale outputs. Enforce operator-pinned HTTPS origins for apply. Verify a clean stop for cold captures. The helper never accepts arbitrary commands, container IDs or mount paths from the browser.

```mermaid
flowchart TD
  Operator --> Pins[Container, paths and enabled operations]
  Pins --> Check[Recheck request, mount and container identity]
  Check -->|Apply| T[Host configuration transaction]
  Check -->|Capture| B[Cold capture]
  B --> Result[Private result]
  T --> Result
```

## Implementation

- Implementation [server/integration/host_agent/mod.rs](../../../../../server/integration/host_agent/mod.rs)
