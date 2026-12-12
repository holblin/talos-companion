[Architecture](../../../README.md) / [Shared UI primitives](../README.md)

# Query feedback

## Contract

Check errors before the pending state. Leave successful content to the consuming page.

```mermaid
flowchart LR
    n0["Query state"] --> n1["Error notice"]
    n0 --> n2["Pending notice"]
    n0 --> n3["Settled view"]
```

## Implementation

- Implementation [web/src/client/components/QueryNotice/index.tsx](../../../../../web/src/client/components/QueryNotice/index.tsx)

**Related modules** · [Shared layout styles](../layout/README.md)

## Acceptance scenario

Simulate loading followed by a failed query and then success. Verify stale feedback disappears on recovery.

**Related tests** · [frontend.test.tsx](../../../../../web/delivery/verification/vitest/frontend.test.tsx)
