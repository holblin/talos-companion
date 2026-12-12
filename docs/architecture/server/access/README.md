[Architecture](../../README.md) / [Companion service](../README.md)

# Access and connector management

## Contract

Provider authorization, verified access and issuer activation are separate milestones. Provider-wide removal can affect multiple URLs. See the [connection guide](../../../connections.md).

```mermaid
flowchart TD
    n0["Profile request"] --> n1["Control files"] --> n2["Agent"] --> n3["Cloudflare"]
    n2 --> n4["Tailscale LocalAPI"]
    n3 --> n5["HTTPS verification"]
    n4 --> n5
    n6["LAN certificate"] --> n5
    n7["Supplemental DNS"] --> n5
    n5 --> n8["Saved URL"] --> n9["Active issuer"]
```

## Modules

- [Connector control protocol](connections/README.md) — Supervise the bundled agent when applicable and expose capabilities from its heartbeat.
- [Provider lifecycle and proxy](connection_agent/README.md) — Run as a separate executable mode.
- [Tailscale LocalAPI](tailscale/README.md) — Use the private daemon socket with redirects and proxies disabled.
- [Supplemental DNS resolution](cloudflare_dns/README.md) — Validate the queried domain.
- [HTTPS access and issuer selection](companion_setup/README.md) — Prepare a host-specific local certificate and expose its public CA.
