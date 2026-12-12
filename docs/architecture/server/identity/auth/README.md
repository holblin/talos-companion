[Architecture](../../../README.md) / [Identity and owner access](../README.md)

# Setup, sessions and accounts

## Contract

Check the request marker and origin rules on mutations. Gate initialization on the setup token, passphrase confirmation and empty store. Hash passwords, rate-limit sign-in and resolve eight-hour sessions against current users. Preserve at least one administrator and unique email addresses.

```mermaid
flowchart TD
    n0["Setup token"] --> n1["First administrator"] --> n2["Store"]
    n3["Login"] --> n4["Verify password"] --> n5["Session cookie"] --> n6["Current user"] --> n7["Admin gate"]
    n7 --> n8["Account changes"] --> n2
```

## Implementation

- Implementation [src/server/identity/auth/mod.rs](../../../../../src/server/identity/auth/mod.rs)

**Related modules** · [Application state](../../runtime/model/README.md) · [Owner recovery](../recovery/README.md) · [Connector control protocol](../../access/connections/README.md)

**[HTTP surface](../../routes.md)**

- `GET /api/status`
- `POST /api/setup`
- `POST /api/setup/check`
- `POST /api/login`
- `POST /api/logout`
- `GET /api/me`
- `POST /api/password`
- `GET /api/users`
- `POST /api/users`
- `DELETE /api/users/{id}`
- `PUT /api/users/{id}`

## Acceptance scenario

Try demoting or deleting the last administrator and then edit another account. The first two operations must fail and the edit must preserve the subject ID.

**Related tests** · [accounts.mjs](../../../../../delivery/verification/http/accounts.mjs) · [integration.mjs](../../../../../delivery/verification/http/integration.mjs)
