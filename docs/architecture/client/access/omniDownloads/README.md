[Architecture](../../../README.md) / [Access and Omni workflows](../README.md)

# YAML download transport

## Contract

Send the request marker and serialize optional JSON. Use no-store and transient object URLs for omni.yaml. Propagate JSON error messages without putting the configuration in the query cache.

```mermaid
flowchart LR
    n0["GET or POST"] --> n1["Uncached fetch"] --> n2["Response blob"] --> n3["Download link"] --> n4["Release URL"]
```

## Implementation

- Implementation [web/src/client/access/omniDownloads/index.ts](../../../../../web/src/client/access/omniDownloads/index.ts)

**Related modules** · [Connection and repair workflow](../OmniSetup/README.md) · [New Omni configuration](../OmniBootstrap/README.md)

## Acceptance scenario

Reject a failed response without triggering a download. On success click once and revoke the object URL after dispatch.

**Related tests** · [omni.test.tsx](../../../../../web/delivery/verification/vitest/omni.test.tsx)
