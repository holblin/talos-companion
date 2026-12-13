[Architecture](../../../README.md) / [Access and Omni workflows](../README.md)

# Network repair and rehearsal

## Contract

An administrator can compare the browser origin with the active issuer and find saved Local HTTPS addresses even when a provider fails. Prefer restoring DNS and certificate trust for the same hostname. Show missing, pending and failed Companion checks independently of owner observations. The disclosure makes no requests and cannot activate an issuer or remove a route.

The four owner confirmations live in component state. Reset them between drills. Changing issuer or leaving the page discards them. No archive, connector or storage format changes. After host loss, recreate connector state and trust before relying on previous addresses. Keep the [offline procedure](../../../../connections.md#rehearse-a-router-change-or-provider-outage) separately.

```mermaid
flowchart TD
    A["Browser origin and catalog"] --> B["Compare with issuer"]
    C["Companion URL health"] --> B
    B --> D["Repair LAN DNS or use trusted local HTTPS"]
    D --> E["Owner tests browser access"]
    D --> F["Owner tests Omni login"]
    D --> G["Owner confirms new signed backup"]
    D --> H["Owner checks nodes"]
    B --> I["If migration is necessary, verify another URL in Public URLs"]
    I --> J["Issuer changes clear confirmations"]
```

## Implementation

- Implementation [client/access/NetworkRepair/index.tsx](../../../../../client/access/NetworkRepair/index.tsx)

**Related modules** · [Public URL administration](../PublicUrls/README.md) · [Shared layout styles](../../components/layout/README.md)

## Acceptance scenario

Simulate an unavailable provider. Confirm browser access alone, reset, then change the issuer. A successful server check must leave all four items unchecked. With an empty catalog show local preparation advice. Manually repeat the subnet and provider outage drills with Kubernetes offline, then bring nodes online and verify actual login and backup before retiring the old path.

**Related tests** · [omni.test.tsx](../../../../../delivery/verification/vitest/omni.test.tsx)
