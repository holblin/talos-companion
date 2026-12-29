[Parent](../README.md)

# Omni cluster versions

## Contract

Show the admin overview inventory after Omni sign-in is configured. Scope cached results by user. Label configured fallback versions and display independent update states. Show the saved origin, accept a masked Reader key and clear it on success. Container-managed credentials stay read-only. Refresh repeats the read without modifying Omni.

```mermaid
flowchart LR
    Overview --> OmniClusters
    OmniClusters -->|Connect, replace or forget| ReaderSettings --> InventoryAPI
    OmniClusters --> InventoryAPI
    InventoryAPI --> VersionRows
```

- Implementation [client/access/OmniClusters/index.tsx](../../../../../client/access/OmniClusters/index.tsx)

Explicitly opt into Admin automation. Display the expiry and flag overdue renewal. Reader remains the default.
