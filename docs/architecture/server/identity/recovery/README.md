[Architecture](../../../README.md) / [Identity and owner access](../README.md)

# Owner recovery

## Contract

Persist a digest and expiry under a recovery lock. A code lasts 900 seconds with a five-attempt ceiling. Expose expiration to the browser and keep the code in private logs or CLI output. Separately, authorize first-run export of the backup passphrase to supported age or SSH recipients, optionally fetched from GitHub.

```mermaid
flowchart TD
    n0["Sign in request"] --> n1["Private log code"] --> n2["Email and code check"] --> n3["New password"]
    n4["Setup token"] --> n5["Recipient keys"] --> n6["Encrypted passphrase copy"]
```

## Implementation

- Implementation [src/server/identity/recovery/mod.rs](../../../../../src/server/identity/recovery/mod.rs)

**Related modules** · [Application state](../../runtime/model/README.md) · [Setup, sessions and accounts](../auth/README.md)

**[HTTP surface](../../routes.md)**

- `POST /api/setup/recovery-key`
- `POST /api/setup/github-keys`
- `POST /api/password/recover`
- `POST /api/password/recovery-code`

## Acceptance scenario

Use a valid reset once and reject replay. Decrypt an exported key copy with the matching private key and reject an unrelated key. A password reset must leave the archive passphrase unchanged.

**Related tests** · [recovery.mjs](../../../../../delivery/verification/http/recovery.mjs)
