[Architecture](../../../README.md) / [Shared UI primitives](../README.md)

# Document section

## Contract

Expose a labelled section with optional heading and anchor. Make identified sections programmatically focusable and allow constrained content to shrink.

```mermaid
flowchart LR
    n0["Title or label"] --> n1["Section landmark"] --> n2["Card content"] --> n3["Children"]
```

## Implementation

- Implementation [web/src/client/components/Panel/index.tsx](../../../../../web/src/client/components/Panel/index.tsx)

**Related modules** · [Shared layout styles](../layout/README.md)

## Acceptance scenario

Navigate to an identified panel and focus it. Verify a supplied custom label remains the accessible name when the title differs.

**Related tests** · [frontend.test.tsx](../../../../../web/delivery/verification/vitest/frontend.test.tsx)
