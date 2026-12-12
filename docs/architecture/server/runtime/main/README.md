[Architecture](../../../README.md) / [Service runtime](../README.md)

# Process and HTTP routing

## Contract

Dispatch special modes before loading the serving instance. Race serving, scheduling, connector supervision and shutdown in Tokio. Merge static routes and the S3 router with the API. Apply CSP and framing protection across the router. Restrict the credential-bearing overview to admins.

```mermaid
flowchart TD
    n0["CLI flags"] --> n1["Health or recovery or agent"]
    n2["Normal start"] --> n3["Load App"] --> n4["Listener"]
    n3 --> n5["Scheduler"]
    n3 --> n6["Supervisor"]
    n4 --> n7["Axum router"] --> n8["Response headers"]
```

## Implementation

- Implementation [src/server/runtime/main/mod.rs](../../../../../src/server/runtime/main/mod.rs)

**Related modules** · [Application state](../model/README.md) · [Backup schedule](../../storage/settings/README.md) · [Connector control protocol](../../access/connections/README.md) · [HTTPS access and issuer selection](../../access/companion_setup/README.md) · [S3 receiver](../../storage/receiver/README.md)

**[HTTP surface](../../routes.md)**

- `GET /healthz`
- `GET /api/overview`

## Acceptance scenario

Deep-link to a client view, then request the overview without a session. Expect the app shell for the first request and denial for the second. A successful health probe alone says nothing about remote storage.

**Related tests** · [integration.mjs](../../../../../delivery/verification/http/integration.mjs) · [csp.test.tsx](../../../../../web/delivery/verification/vitest/csp.test.tsx)
