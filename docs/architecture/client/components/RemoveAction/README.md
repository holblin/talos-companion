[Architecture](../../../README.md) / [Shared UI primitives](../README.md)

# Destructive action confirmation

## Contract

Offer a regular or compact action trigger and require confirmation before removal. Show the supplied disabled reason when the action is unavailable.

```mermaid
flowchart LR
    n0["Trigger"] --> n1["Confirmation"] --> n2["Removal callback"]
    n0 --> n3["Disabled explanation"]
```

## Implementation

- Implementation [web/src/client/components/RemoveAction/index.tsx](../../../../../web/src/client/components/RemoveAction/index.tsx)

**Related modules** · [Application shell and page orchestration](../../shell/App/README.md) · [Public URL administration](../../access/PublicUrls/README.md)

## Acceptance scenario

Cancel once and verify the callback never runs. Confirm once and expect one invocation. A disabled action must remain inert.

**Related tests** · [frontend.test.tsx](../../../../../web/delivery/verification/vitest/frontend.test.tsx)
