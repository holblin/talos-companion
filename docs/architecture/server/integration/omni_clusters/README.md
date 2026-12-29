[Parent](../README.md)

# Omni cluster inventory

## Contract

Require a Companion administrator. Use the operator-configured HTTPS origin and Reader key with the isolated Omni client. Each read has a 20-second timeout. Join upgrade statuses by cluster ID and return only version information and the endpoint. A failed status lookup leaves that component unknown. Only completed upgrades with a known previous version can report an available update or a current version.

```mermaid
flowchart LR
    Admin -->|POST with CSRF| VerifyReader --> EncryptedLocalFile
    EncryptedLocalFile --> CheckPinnedOrigin --> Inventory
    Admin --> Inventory
    Inventory --> Clusters
    Inventory --> TalosUpgradeStatuses
    Inventory --> KubernetesUpgradeStatuses
```

- `GET /api/omni/clusters`
- `POST /api/omni/clusters`

Saving a Reader key checks the saved origin and reads Clusters before atomic replacement of the age-encrypted local credential. Two empty fields remove it. A configured environment key takes precedence and requires a pinned endpoint. Never return a key, include it in recovery exports, or silently retarget it.
- Implementation [server/integration/omni_clusters/mod.rs](../../../../../server/integration/omni_clusters/mod.rs)

The optional automation flag requests [Admin enrollment](../omni_account/README.md). Return only expiry metadata alongside cluster results.
