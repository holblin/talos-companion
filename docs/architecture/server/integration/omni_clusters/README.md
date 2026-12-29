[Parent](../README.md)

# Omni cluster inventory

## Contract

Require a Companion administrator. Use the operator-configured HTTPS origin and Reader key with the isolated Omni client. Each read has a 20-second timeout. Join upgrade statuses by cluster ID and return only version information and the endpoint. A failed status lookup leaves that component unknown. Only completed upgrades with a known previous version can report an available update or a current version.

```mermaid
flowchart LR
    Admin --> Inventory
    Inventory --> Clusters
    Inventory --> TalosUpgradeStatuses
    Inventory --> KubernetesUpgradeStatuses
```

- `GET /api/omni/clusters`
- Implementation [server/integration/omni_clusters/mod.rs](../../../../../server/integration/omni_clusters/mod.rs)
