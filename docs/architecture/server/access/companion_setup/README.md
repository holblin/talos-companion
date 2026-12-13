[Architecture](../../../README.md) / [Access and connector management](../README.md)

# HTTPS access and issuer selection

## Contract

Prepare a host-specific local certificate and expose its public CA. Verify endpoints before saving access. Support alternate DNS with a pending-local-DNS signal. Activation requires a verified profile and URL and a fresh check. Clear pending codes under the memory lock when the issuer changes. Distinguish saved URL removal from provider-wide cleanup.

```mermaid
flowchart TD
    n0["Listener"] --> n1["HTTP or local TLS"] --> n2["Same router"]
    n3["Candidate URL"] --> n4["Verify instance"] --> n5["Saved access"]
    n5 --> n6["Reverify and activate"] --> n7["Persist integration"] --> n8["Publish issuer"]
    n5 --> n9["Removal safety check"] --> n10["Provider cleanup"]
    n5 --> Share{Administrator opts in?}
    Share -->|Verified HTTPS only| Visible[Include origin in public status]
```

Sharing is a separate administrator action protected by CSRF checks. Match the saved profile and exact Companion URL. New and legacy entries default to private. Rechecking the same entry preserves the preference. Failed verification hides the link until verified again. The current HTTPS issuer is always public.

## Implementation

- Implementation [server/access/companion_setup/mod.rs](../../../../../server/access/companion_setup/mod.rs)

**Related modules** · [Connector control protocol](../connections/README.md) · [Endpoint verification](../../integration/endpoint_checks/README.md) · [Supplemental DNS resolution](../cloudflare_dns/README.md) · [Omni identity provider](../../identity/oidc/README.md)

**[HTTP surface](../../routes.md)**

- `GET /api/companion/access`
- `POST /api/companion/access`
- `DELETE /api/companion/access`
- `POST /api/companion/access/health`
- `POST /api/companion/access/visibility`
- `POST /api/companion/local`
- `GET /api/companion/ca`
- `POST /api/companion/check`
- `POST /api/companion/activate`

## Acceptance scenario

Save a second origin and verify the issuer stays unchanged until activation. Reject disconnect of a provider still needed by the active issuer, including aliases. Confirm old codes fail after switching.

**Related tests** · [companion-setup.mjs](../../../../../delivery/verification/http/companion-setup.mjs) · [public-urls.mjs](../../../../../delivery/verification/http/public-urls.mjs)
