[Architecture](../../../README.md) / [Access and connector management](../README.md)

# Tailscale LocalAPI

## Contract

Use the private daemon socket with redirects and proxies disabled. Bound JSON to 1 MiB and keep daemon error bodies private. Preserve unrelated preferences and Serve routes. Use the returned ETag for a conditional write before logout.

```mermaid
flowchart LR
    n0["Unix socket"] --> n1["Status and preferences"] --> n2["Login"]
    n0 --> n3["Read Serve config"] --> n4["Conditional update"] --> n5["Logout on disconnect"]
```

## Implementation

- Implementation [src/server/access/tailscale/mod.rs](../../../../../src/server/access/tailscale/mod.rs)

**Related modules** · [Provider lifecycle and proxy](../connection_agent/README.md)

## Acceptance scenario

Simulate a missing or stale ETag. Reject the write and avoid proceeding to logout after a failed update. Verify unmanaged routes survive disconnect.

**Related tests** · [connections.mjs](../../../../../delivery/verification/http/connections.mjs)
