[Architecture](../../../README.md) / [Identity and owner access](../README.md)

# Setup, sessions and accounts

## Contract

Check the request marker and origin rules on mutations. Gate initialization on the setup token, passphrase confirmation and empty store. Hash passwords, rate-limit sign-in and resolve eight-hour sessions against current users. Preserve at least one administrator and unique email addresses.

```mermaid
flowchart TD
    n0["Setup token"] --> n1["First administrator"] --> n2["Store"]
    n3["Login"] --> n4["Verify password"] --> n5["Session cookie"] --> n6["Current user"] --> n7["Admin gate"]
    n7 --> n8["Account changes"] --> n2
    Issuer[HTTPS issuer] --> Status[Public status]
    Shared[Verified shared HTTPS origins] --> Status
    Status --> Choice[HTTP sign-in warning]
```

For initialized installations, `GET /api/status` returns `https_required` according to the issuer's Secure cookie policy. The public `sign_in_urls` list starts with the HTTPS issuer when present. Append only verified HTTPS Companion origins explicitly shared by an administrator. Deduplicate origins and exclude removed addresses, credentials, paths and other integration fields. Before setup the list is empty.

## Implementation

- Implementation [server/identity/auth/mod.rs](../../../../../server/identity/auth/mod.rs)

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
