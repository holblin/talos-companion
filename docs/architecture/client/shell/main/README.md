[Architecture](../../../README.md) / [Application shell](../README.md)

# Browser entry

## Contract

Load Spectrum page styles and attach the shared document class. Mount the router inside the shared query provider once the root exists.

```mermaid
flowchart LR
    n0["HTML root"] --> n1["StrictMode"] --> n2["Query provider"] --> n3["Router provider"]
```

## Implementation

- Implementation [web/src/client/shell/main/index.tsx](../../../../../web/src/client/shell/main/index.tsx)

**Related modules** · [Route tree](../router/README.md) · [Query cache policy](../query/README.md) · [Shared layout styles](../../components/layout/README.md)

## Acceptance scenario

Remove the root in a harness and expect a clear startup error. With a root, navigation must reuse the same query client.

**Related tests** · [frontend.test.tsx](../../../../../web/delivery/verification/vitest/frontend.test.tsx)
