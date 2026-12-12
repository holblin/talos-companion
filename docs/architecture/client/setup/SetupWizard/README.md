[Architecture](../../../README.md) / [Setup and account forms](../README.md)

# First-run workflow

## Contract

Keep create and restore inputs separate. Obtain deployment details with the setup header. Collect schedule settings on create and archive credentials plus optional account override on restore. Require review of the installation passphrase.

```mermaid
flowchart LR
    n0["Choose mode"] --> n1["Check setup token"] --> n2["Account or archive"] --> n3["Review"] --> n4["Initialize"]
    n3 --> n5["Restore multipart"]
```

## Implementation

- Implementation [web/src/client/setup/SetupWizard/index.tsx](../../../../../web/src/client/setup/SetupWizard/index.tsx)

**Related modules** · [Shared layout styles](../../components/layout/README.md) · [Single file selection](../../components/FilePicker/README.md) · [Mutation feedback](../../shell/useTask/README.md) · [Form field adapter](../../components/Field/README.md) · [JSON transport](../../shell/api/README.md) · [Passphrase custody](../RecoveryPassphrase/README.md) · [Setup, sessions and accounts](../../../server/identity/auth/README.md) · [Archive creation and restore](../../../server/storage/backup/README.md)

## Acceptance scenario

Try an invalid token and remain before protected setup data. Restore using a different archive passphrase from the new installation secret and verify the correct values reach the server.

**Related tests** · [recovery.mjs](../../../../../delivery/verification/http/recovery.mjs) · [frontend.test.tsx](../../../../../web/delivery/verification/vitest/frontend.test.tsx)
