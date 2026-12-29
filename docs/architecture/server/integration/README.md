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
```

## Modules

- [Endpoint verification](endpoint_checks/README.md) — Run three concurrent checks from Companion.
- [Omni configuration lifecycle](omni/README.md) — Validate profiles and origins.
- [Omni backup API](omni_backup/README.md)
- [Omni cluster inventory](omni_clusters/README.md)
