[Architecture](../../../README.md) / [Access and Omni workflows](../README.md)

# Verification retry policy

## Contract

Retry failed checks at up to five-second intervals until the ten-minute deadline. Propagate 401 and 403 immediately. Check cancellation before delivering a success and pass local DNS status to the callback.

```mermaid
flowchart TD
    n0["Check URL"] --> n1["Verified callback"]
    n0 --> n2["Authorization failure"]
    n0 --> n3["Transient failure"] --> n4["Wait"] --> n0
    n4 --> n5["Abort or deadline"]
```

## Implementation

- Implementation [web/src/client/access/verifyCompanion/index.ts](../../../../../web/src/client/access/verifyCompanion/index.ts)

**Related modules** · [JSON transport](../../shell/api/README.md) · [Connection and repair workflow](../OmniSetup/README.md) · [HTTPS access and issuer selection](../../../server/access/companion_setup/README.md)

## Acceptance scenario

Abort while waiting and expect false with no callback. Simulate a transient failure then success and ensure the callback fires once.

**Related tests** · [verifyCompanion.test.tsx](../../../../../web/delivery/verification/vitest/verifyCompanion.test.tsx)
