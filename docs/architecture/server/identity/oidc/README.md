[Architecture](../../../README.md) / [Identity and owner access](../README.md)

# Omni identity provider

## Contract

Advertise discovery and JWKS for the live issuer. Require code flow and openid with only supported scopes. Accept S256 when PKCE is supplied. Bind the 60-second code to issuer and redirect. Authenticate the client, consume the grant and issue RS256 tokens. Require an access token for userinfo.

```mermaid
flowchart TD
    n0["Authorization request"] --> n1["Client and redirect check"] --> n2["Session"] --> n3["Single use code"]
    n3 --> n4["Client authentication and PKCE"] --> n5["Signed tokens"]
    n5 --> n6["Userinfo"]
```

## Implementation

- Implementation [src/server/identity/oidc/mod.rs](../../../../../src/server/identity/oidc/mod.rs)

**Related modules** · [Setup, sessions and accounts](../auth/README.md) · [Application state](../../runtime/model/README.md)

**[HTTP surface](../../routes.md)**

- `POST /api/oidc`
- `GET /.well-known/openid-configuration`
- `GET /oauth/jwks`
- `GET /oauth/authorize`
- `POST /oauth/token`
- `GET /oauth/userinfo`

## Acceptance scenario

Redeem one code twice, supply a wrong verifier, and use an ID token at userinfo. Reject each invalid exchange. Recheck outstanding grants when switching issuer.

**Related tests** · [integration.mjs](../../../../../delivery/verification/http/integration.mjs) · [public-urls.mjs](../../../../../delivery/verification/http/public-urls.mjs)
