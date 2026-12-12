[Architecture](../../../README.md) / [Shared UI primitives](../README.md)

# Credential display

## Contract

Mask initially, label each action and copy the underlying value. Reset pending state after either clipboard outcome. Offer manual selection on failure.

```mermaid
flowchart LR
    n0["Masked value"] --> n1["Reveal or hide"]
    n0 --> n2["Clipboard"] --> n3["Feedback"]
```

## Implementation

- Implementation [web/src/client/components/Secret/index.tsx](../../../../../web/src/client/components/Secret/index.tsx)

**Related modules** · [Shared layout styles](../layout/README.md)

## Acceptance scenario

Deny clipboard access and verify a useful error without exposing the secret in a toast. Toggle reveal and hide again.

**Related tests** · [secret.test.tsx](../../../../../web/delivery/verification/vitest/secret.test.tsx)
