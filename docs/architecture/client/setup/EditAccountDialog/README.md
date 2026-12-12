[Architecture](../../../README.md) / [Setup and account forms](../README.md)

# Account editor

## Contract

Edit the selected account through the ID-specific update endpoint. Preserve the identifier and delegate administrator invariants to the server. Report failed edits without treating them as saved.

```mermaid
flowchart LR
    n0["Selected user"] --> n1["Edit form"] --> n2["Submit update"] --> n3["Refresh accounts"]
    n2 --> n4["Inline error"]
```

## Implementation

- Implementation [web/src/client/setup/EditAccountDialog/index.tsx](../../../../../web/src/client/setup/EditAccountDialog/index.tsx)

**Related modules** · [Form field adapter](../../components/Field/README.md) · [JSON transport](../../shell/api/README.md) · [Mutation feedback](../../shell/useTask/README.md) · [Shared layout styles](../../components/layout/README.md) · [Setup, sessions and accounts](../../../server/identity/auth/README.md)

## Acceptance scenario

Attempt a duplicate email and verify the failure is visible. Save a valid edit and check that the refreshed list contains the same subject.

**Related tests** · [accounts.mjs](../../../../../delivery/verification/http/accounts.mjs) · [frontend.test.tsx](../../../../../web/delivery/verification/vitest/frontend.test.tsx)
