[Architecture](../../README.md) / [Companion service](../README.md)

# Identity and owner access

## Contract

The same user ID identifies an account across email edits and Omni sign-in. A browser session, an Omni access token and an owner reset code have separate lifetimes and audiences.

```mermaid
flowchart TD
    n0["Setup"] --> n1["Account store"] --> n2["Session"]
    n2 --> n3["OIDC authorization"] --> n4["Omni"]
    n5["Owner recovery"] --> n1
    n0 --> n6["Encrypted passphrase export"]
```

## Modules

Follow the [Omni sign-in sequence and issuer migration](login.md) across the browser, account service and Omni.

- [Setup, sessions and accounts](auth/README.md) — Check the request marker and origin rules on mutations.
- [Omni identity provider](oidc/README.md) — Advertise discovery and JWKS for the live issuer.
- [Owner recovery](recovery/README.md) — Persist a digest and expiry under a recovery lock.
