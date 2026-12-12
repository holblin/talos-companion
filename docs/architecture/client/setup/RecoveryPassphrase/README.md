[Architecture](../../../README.md) / [Setup and account forms](../README.md)

# Passphrase custody

## Contract

Support saving and confirming the installation secret and optionally downloading an encrypted copy. Surface unsupported GitHub keys and guard secure-context clipboard use. Keep the confirmation value under wizard control.

```mermaid
flowchart LR
    n0["Setup secret"] --> n1["Save and confirm"]
    n2["GitHub username"] --> n3["Recipient list"] --> n4["Encrypted export"]
    n5["Manual keys"] --> n3
```

## Implementation

- Implementation [web/src/client/setup/RecoveryPassphrase/index.tsx](../../../../../web/src/client/setup/RecoveryPassphrase/index.tsx)

**Related modules** · [Shared layout styles](../../components/layout/README.md) · [Mutation feedback](../../shell/useTask/README.md) · [JSON transport](../../shell/api/README.md) · [Owner recovery](../../../server/identity/recovery/README.md)

## Acceptance scenario

Uncheck saved status and verify the secret can be viewed again. Fail recipient lookup and verify the wizard still allows manual key entry.

**Related tests** · [recovery.mjs](../../../../../delivery/verification/http/recovery.mjs) · [frontend.test.tsx](../../../../../web/delivery/verification/vitest/frontend.test.tsx)
