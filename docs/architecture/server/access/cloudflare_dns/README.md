[Architecture](../../../README.md) / [Access and connector management](../README.md)

# Supplemental DNS resolution

## Contract

Validate the queried domain. Reject failed or truncated DNS responses. Match owner name and requested address family. Supply candidate addresses while leaving HTTPS certificate checks bound to the original host.

```mermaid
flowchart LR
    n0["Public hostname"] --> n1["DNS over HTTPS"] --> n2["A and AAAA filtering"] --> n3["Port 443 addresses"] --> n4["Hostname TLS check"]
```

## Implementation

- Implementation [src/server/access/cloudflare_dns/mod.rs](../../../../../src/server/access/cloudflare_dns/mod.rs)

**Related modules** · [HTTPS access and issuer selection](../companion_setup/README.md) · [Endpoint verification](../../integration/endpoint_checks/README.md)

## Acceptance scenario

Mix unrelated names and families into a response. Ignore unrelated answers and reject a matching record with an invalid address type. Never accept a certificate for a different host.

**Related tests** · [companion-setup.mjs](../../../../../delivery/verification/http/companion-setup.mjs)
