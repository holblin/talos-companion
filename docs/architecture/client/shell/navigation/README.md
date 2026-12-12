[Architecture](../../../README.md) / [Application shell](../README.md)

# Destination registry

## Contract

Define the seven named destinations and derive the View type from their keys. Keep labels and paths synchronized with the application shell and server deep links.

```mermaid
flowchart LR
    n0["View label"] --> n1["Typed destination map"] --> n2["Path"] --> n3["Router"]
```

## Implementation

- Implementation [web/src/client/shell/navigation/index.ts](../../../../../web/src/client/shell/navigation/index.ts)

**Related modules** · [Route tree](../router/README.md) · [Application shell and page orchestration](../App/README.md)

## Acceptance scenario

Change a destination in a test branch and verify every menu entry and direct URL still resolves, including change-password.

**Related tests** · [frontend.test.tsx](../../../../../web/delivery/verification/vitest/frontend.test.tsx)
