[Architecture](../../../README.md) / [Application shell](../README.md)

# Query cache policy

## Contract

Use a shared TanStack client with 30-second query freshness and automatic retries disabled for both reads and mutations. Feature code owns invalidation and explicit polling.

```mermaid
flowchart LR
    n0["Query key"] --> n1["Shared client"] --> n2["Fresh cached data"]
    n1 --> n3["Stale query"] --> n4["Fetch once"]
```

## Implementation

- Implementation [web/src/client/shell/query/index.ts](../../../../../web/src/client/shell/query/index.ts)

**Related modules** · [Browser entry](../main/README.md) · [Application shell and page orchestration](../App/README.md)

## Acceptance scenario

Fail a mutation and verify no automatic replay. Invalidate a visible cached query and confirm it can refresh within the freshness window.

**Related tests** · [frontend.test.tsx](../../../../../web/delivery/verification/vitest/frontend.test.tsx)
