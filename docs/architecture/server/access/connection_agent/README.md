[Architecture](../../../README.md) / [Access and connector management](../README.md)

# Provider lifecycle and proxy

## Contract

Run as a separate executable mode. Manage provider processes, authorization, private credentials and restart recovery. Filter hop-by-hop headers during forwarding. Match tunnel and DNS ownership before Cloudflare cleanup. Record cleanup progress so retries can finish interrupted work.

```mermaid
flowchart TD
    n0["Control files"] --> n1["Agent"] --> n2["cloudflared"]
    n1 --> n3["tailscaled"]
    n1 --> n4["Heartbeat and status"]
    n5["Provider traffic"] --> n6["Proxy"] --> n7["Configured origin"]
    n8["Cleanup request"] --> n9["Check ownership"] --> n10["Remove managed resources"]
```

## Implementation

- Implementation [src/server/access/connection_agent/mod.rs](../../../../../src/server/access/connection_agent/mod.rs)

**Related modules** · [Connector control protocol](../connections/README.md) · [Tailscale LocalAPI](../tailscale/README.md)

## Acceptance scenario

Interrupt disconnect after remote cleanup and retry. Preserve unrelated DNS records and avoid claiming account-wide revocation. Confirm control status exposes progress without disclosing credentials.

**Related tests** · [connections.mjs](../../../../../delivery/verification/http/connections.mjs) · [public-urls.mjs](../../../../../delivery/verification/http/public-urls.mjs)
