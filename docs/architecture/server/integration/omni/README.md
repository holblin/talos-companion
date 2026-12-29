[Architecture](../../../README.md) / [Omni integration](../README.md)

# Omni configuration lifecycle

## Contract

Validate profiles and origins. Build bootstrap YAML from saved credentials and validated paths. For managed repair, recompute the plan after checking all three endpoints. Require the active origin and matching revision. Save the previous overlay in the vault and attempt to restore it on state persistence failure. The web process never writes the primary file. Only the optional [host agent](../host_agent/README.md) may install a reviewed replacement through the transaction engine. On reviewed export, merge the identity and S3 settings, remove the local backup path and preserve services including an absent advertised URL. Bind the callback to the checked Omni origin. Block conflicting exports unless the owner requests a fresh plan with `migrate_address: true`. Bind that flag to the revision. Overlays cannot migrate addresses. Preserve unrelated values.

```mermaid
flowchart TD
    n0["New installation"] --> n1["Validate bootstrap"] --> n2["Generate YAML"] --> n3["Download"]
    n4["Existing YAML"] --> n5["Scoped plan"] --> n6["Live checks"] --> n7["Revision check"] --> n8["Save previous overlay"] --> n9["Apply overlay"]
    n9 --> n10["Persist callback"]
    Origin[Selected Companion origin] --> OIDC[OIDC provider URL]
    n5 --> Match{Different API address?}
    Match -->|Yes| Resolve[Recheck file address or explicitly preview migration] --> Recheck
    Match -->|No| Recheck[Recheck issuer and revision] --> Export[Full YAML with reviewed changes] --> n10
    Origin --> Receiver[Exported S3 endpoint]
    Receiver --> Bucket[Bucket omni]
```

Generating, exporting a reviewed configuration or applying an overlay starts a new [recovery review](../../storage/evidence/README.md). The current issuer and callback bind that review. Checking bootstrap reachability updates the new-installation review. Reachability and signed receipt are independent observations.

The Companion origin determines the S3 endpoint for every profile. Discard legacy endpoint overrides in input, saved provider records and restored state. Ignore the former `S3_PUBLIC_URL` override. Keep the advertised Omni address independent. Existing external Omni resources change only when the owner applies the new resource.

## Implementation

- Implementation [server/integration/omni/mod.rs](../../../../../server/integration/omni/mod.rs)

**Related modules** · [Endpoint verification](../endpoint_checks/README.md) · [Application state](../../runtime/model/README.md) · [Recovery material vault](../../storage/vault/README.md)

**[HTTP surface](../../routes.md)**

- `GET /api/omni`
- `GET /api/omni/bootstrap`
- `POST /api/omni/bootstrap`
- `GET /api/omni/bootstrap/config`
- `POST /api/omni/bootstrap/check`
- `POST /api/omni/existing/config`
- `POST /api/omni/plan`
- `POST /api/omni/discover`
- `POST /api/omni/apply`
- `GET /api/omni/ca`
- `GET /api/omni/talos-ca`

## Acceptance scenario

Modify the source after preview and reject stale apply. Compare generated fields against the pinned Omni schema. Check that unrelated settings survive and downloaded secrets stay out of status summaries.

**Related tests** · [integration.mjs](../../../../../delivery/verification/http/integration.mjs) · [omni-bootstrap.mjs](../../../../../delivery/verification/http/omni-bootstrap.mjs) · [omni-bootstrap.test.tsx](../../../../../delivery/verification/vitest/omni-bootstrap.test.tsx)
