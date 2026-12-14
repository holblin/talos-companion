[Architecture](../../README.md) / [Companion service](../README.md)

# Omni integration

## Contract

Companion prepares configuration. The operator runs Omni and verifies a real login and backup. See the [Omni guide](../../../omni.md).

```mermaid
flowchart TD
    n0["New installation"] --> n1["Bootstrap YAML"]
    n2["Existing configuration"] --> n3["Plan"] --> n4["Endpoint checks"] --> n5["Apply overlay"]
    n1 --> n4
    n4 --> Review[Host review] --> Confirm[Owner approval] --> Restart[Update Omni and S3] --> n6
    n5 --> n6["OIDC callback"]
```

## Modules

- [Endpoint verification](endpoint_checks/README.md) — Run three concurrent checks from Companion.
- [Omni configuration lifecycle](omni/README.md) — Validate profiles and origins.
- [Guided Omni reconciliation](omni_host/README.md)
