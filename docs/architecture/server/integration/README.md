[Architecture](../../README.md) / [Companion service](../README.md)

# Omni integration

## Contract

Companion prepares configuration. The operator runs Omni and verifies a real login and backup. See the [Omni guide](../../../omni.md).

```mermaid
flowchart TD
    n0["New installation"] --> n1["Bootstrap YAML"]
    n2["Existing configuration"] --> n3["Plan"] --> n4["Endpoint checks"] --> n5["Apply overlay"]
    n3 --> Download[Full YAML] --> Owner[Owner restarts Omni] --> API[Confirmed S3 update]
    n1 --> n4
    n5 --> n6["OIDC callback"]
    API --> Run[Optional coordinated backup]
    Run --> Discovery[Check visible clusters and UUIDs]
    Discovery --> Requests[Manual etcd requests]
    Requests --> Receiver[Verify new signed uploads]
```

## Modules

- [Endpoint verification](endpoint_checks/README.md) — Run three concurrent checks from Companion.
- [Omni configuration lifecycle](omni/README.md) — Validate profiles and origins.
- [Omni backup API](omni_backup/README.md)
- [Omni cluster inventory](omni_clusters/README.md)
- [Manual cluster backups](cluster_backup/README.md)
- [Host configuration transaction](host_transaction/README.md)
- [Omni cold capture](host_capture/README.md)
- [Standalone Omni host process](host_agent/README.md)
- [Reviewed host exchange](host_bridge/README.md)

- [Shared Omni automation credential](omni_account/README.md)
