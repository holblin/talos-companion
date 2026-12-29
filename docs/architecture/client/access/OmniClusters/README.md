[Parent](../README.md)

# Omni cluster versions

## Contract

Show the admin overview inventory after Omni sign-in is configured. Scope cached results by user. Label configured fallback versions and display independent update states. Refresh repeats the read without modifying Omni.

```mermaid
flowchart LR
    Overview --> OmniClusters
    OmniClusters --> InventoryAPI
    InventoryAPI --> VersionRows
```

- Implementation [client/access/OmniClusters/index.tsx](../../../../../client/access/OmniClusters/index.tsx)
