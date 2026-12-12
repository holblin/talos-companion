[Architecture](../../../README.md) / [Application shell](../README.md)

# Route tree

## Contract

Build routes from navigation destinations plus the legacy identity path. Bridge Spectrum navigation into TanStack Router, restore scroll and support injected test history.

```mermaid
flowchart LR
    n0["History"] --> n1["Root provider"] --> n2["Outlet"] --> n3["App"]
    n1 --> n4["Toast container"]
    n5["Unknown URL"] --> n6["Return link"]
```

## Implementation

- Implementation [web/src/client/shell/router/index.tsx](../../../../../web/src/client/shell/router/index.tsx)

**Related modules** · [Shared layout styles](../../components/layout/README.md) · [Application shell and page orchestration](../App/README.md) · [Destination registry](../navigation/README.md)

## Acceptance scenario

Open an unknown path and use the return link. Check direct loading and back navigation for a known destination against the server shell routes.

**Related tests** · [frontend.test.tsx](../../../../../web/delivery/verification/vitest/frontend.test.tsx)
