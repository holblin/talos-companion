[Architecture](../../README.md) / [Identity](README.md)

# Omni sign-in and issuer changes

```mermaid
sequenceDiagram
    actor User
    participant Browser
    participant Omni
    participant Provider as Companion OIDC
    participant Auth as Companion accounts
    User->>Browser: Open Omni
    Omni->>Provider: Discover issuer and keys
    Omni-->>Browser: Redirect to authorization endpoint
    Browser->>Provider: Client ID, redirect, scopes, state and optional PKCE
    Provider->>Provider: Validate request before redirecting
    opt No usable session
        Provider-->>Browser: Redirect to sign-in with next URL
        Browser->>Auth: Submit credentials
        Auth-->>Browser: Set session cookie
        Browser->>Provider: Resume authorization
    end
    Provider->>Auth: Resolve current account
    Provider-->>Browser: Redirect to registered callback with code and state
    Browser->>Omni: Follow callback
    Omni->>Provider: Authenticate client and exchange code
    alt Invalid, expired or already consumed
        Provider-->>Omni: Reject exchange
    else Valid grant
        Provider-->>Omni: Signed ID token and access token
        Omni->>Provider: Request userinfo using access token
        Provider-->>Omni: Account claims
    end
```

[Authorization](oidc/README.md) validates the configured client and exact redirect URI. The subject is the account ID. Keep the issuer and subject pair stable when editing profile information. The account session lasts eight hours, the single-use code lasts one minute and the token response advertises five minutes.

## Moving an issuer

1. Save a new [verified access method](../access/companion_setup/README.md). Confirm the browser and Omni can reach it and trust its certificate.
2. Activate the verified origin. The service checks it again, persists integration state and invalidates outstanding authorization codes on issuer change. A saved URL alone leaves the current issuer in place.
3. Regenerate or review [Omni configuration](../integration/omni/README.md). Check discovery, redirect URI and the signed receiver endpoint. Treat an issuer change as an identity migration even if subject strings remain stable.
4. Exercise sign-in and an actual Omni upload before disconnecting the old provider. Removing one saved URL and deleting managed provider resources have different effects.

Review [public URL tests](../../../../delivery/verification/http/public-urls.mjs) and [account tests](../../../../delivery/verification/http/accounts.mjs) when changing this boundary.
