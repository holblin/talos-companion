[Architecture](../../../README.md) / [Service runtime](../README.md)

# Application state

## Contract

Hold an exclusive instance lock for the process lifetime. A missing state file represents first run. Keep password hashes and integration secrets in Store, sessions and grants in Memory, and live issuer and settings in watch channels. Resolve secret overrides or private files at startup.

```mermaid
flowchart TD
    n0["Data directory"] --> n1["Instance lock"] --> n2["Load state"]
    n2 --> n3["Optional Store"]
    n2 --> n4["Watch channels"]
    n5["Store update"] --> n6["Synced temporary file"] --> n7["state.json"]
```

## State ownership

```mermaid
classDiagram
    App *-- "0..1" Store : state.json
    App *-- Memory : process lifetime
    App *-- Settings : config.json
    Store *-- "1..*" User
    Store *-- Drive
    Store *-- "0..1" NetworkConfig
    Store *-- Integration
    Store *-- "0..1" Bootstrap
    Settings *-- Schedule
    Settings *-- Retention
    Memory *-- "0..*" Session
    Memory *-- "0..*" Code
    Session --> User : user_id
    Code --> User : user_id
    class Store {
        version
        signing_key
        client_id
        client_secret
        redirect_uri
        s3_access_key
        s3_secret_key
    }
    class Integration {
        profile
        companion_url
        omni_url
    }
    class Memory {
        drive_states
        attempts
    }
```

The serialized integration retains `s3_endpoint` for older readers. On write it equals `companion_url`. On read the legacy value is ignored, including during restore.

This view groups logical ownership. NetworkConfig represents the network backup module’s Config. App clones share handles. The Store lock protects optional initialized state, the memory mutex protects sessions and grants, and watch channels distribute issuer and settings changes. The issuer starts from a non-empty stored Companion URL, then PUBLIC_URL, then the localhost default.

Review [archive compatibility](../../storage/storage.md) when changing a serialized type. The connector access catalog is separate from the active integration in Store. Restoring the integration alone cannot recover a provider identity.

## Implementation

- Implementation [server/runtime/model/mod.rs](../../../../../server/runtime/model/mod.rs)

**Related modules** · [Backup schedule](../../storage/settings/README.md) · [Network share destination](../../storage/network_backup/README.md) · [Omni configuration lifecycle](../../integration/omni/README.md)

## Acceptance scenario

Start a second service on the same directory and expect lock failure. Restart initialized storage without a required secret or override and expect failure instead of key regeneration.

**Related tests** · [integration.mjs](../../../../../delivery/verification/http/integration.mjs)
