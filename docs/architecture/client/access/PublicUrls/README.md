[Architecture](../../../README.md) / [Access and Omni workflows](../README.md)

# Public URL administration

## Contract

Match checks to saved access entries and identify the active issuer. Explain migration and provider-wide effects before removal. Keep removal of one saved entry distinct from disconnecting all URLs for a provider.

Scope health results to the issuer and catalog. Pass the matching issuer result to [network repair](../NetworkRepair/README.md). Hide migration during checks and on query failure. A manual recheck clears consent. Require owner confirmation of a fresh browser test and trust from Omni’s host, then reverify the selected URL before activation. The old route remains saved.

```mermaid
flowchart TD
    n0["Saved accesses"] --> n1["Health results"] --> n2["URL actions"]
    n1 --> n6["Network rehearsal"]
    n2 --> n7["Confirm replacement and reverify"] --> n3["Change issuer"]
    n2 --> n4["Forget URL"]
    n2 --> n5["Disconnect provider"]
    n2 --> Share[Show or hide a verified alternate sign-in link]
    Share --> Status[Refresh access catalog and public status]
```

Only an explicit sharing selection exposes an alternate address before login. The control changes visibility without migrating the issuer or authorizing a provider.

## Implementation

- Implementation [client/access/PublicUrls/index.tsx](../../../../../client/access/PublicUrls/index.tsx)

**Related modules** · [JSON transport](../../shell/api/README.md) · [Document section](../../components/Panel/README.md) · [Form field adapter](../../components/Field/README.md) · [Destructive action confirmation](../../components/RemoveAction/README.md) · [Shared layout styles](../../components/layout/README.md) · [Mutation feedback](../../shell/useTask/README.md) · [Access and Omni page selection](../AccessPages/README.md) · [Connection and repair workflow](../OmniSetup/README.md) · [HTTPS access and issuer selection](../../../server/access/companion_setup/README.md)

## Acceptance scenario

With two URLs on one provider, inspect both removal paths. The full disconnect warning must identify the shared impact and the active provider must remain protected.

**Related tests** · [public-urls.mjs](../../../../../delivery/verification/http/public-urls.mjs) · [frontend.test.tsx](../../../../../delivery/verification/vitest/frontend.test.tsx) · [omni.test.tsx](../../../../../delivery/verification/vitest/omni.test.tsx)
