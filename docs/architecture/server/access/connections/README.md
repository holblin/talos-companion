[Architecture](../../../README.md) / [Access and connector management](../README.md)

# Connector control protocol

## Contract

Supervise the bundled agent when applicable and expose capabilities from its heartbeat. Correlate requests by ID and expiry. Bound connection attempts to 600 seconds and cleanup requests to 180 seconds. Separate control files, private provider state and saved settings.

```mermaid
flowchart TD
    n0["Admin request"] --> n1["Validate profile"] --> n2["request.json"] --> n3["Agent"]
    n3 --> n4["status.json"] --> n5["Matching request"]
    n6["Heartbeat"] --> n7["Availability"]
    n8["Disconnect"] --> n9["Cleanup request"] --> n10["Cleanup status"]
    Admin[Authenticated administrator] --> Preview[Inspect HTTPS origin]
    Preview --> Abort[Check candidate root against chain and name then abort TLS]
    Abort --> Review[Return PEM and SHA-256 for owner review]
    Review -->|Separate location request| Verify[Verify HTTPS and hostname]
    Verify -->|Success| Save[Save public trust certificate]
```

## Certificate inspection

An administrator with CSRF protection supplies an Omni address. Normalize to an HTTPS origin, defaulting to HTTPS for a bare hostname. Connect directly from Companion with an eight-second deadline. Consider up to ten certificates, each at most 24,000 DER bytes. Offer a self-issued server certificate or a presented self-issued CA only when the chain and hostname validate against that candidate. If the root is missing, request the public CA file. Reject the handshake before any HTTP request. Return the origin, PEM, CA flag and uppercase SHA-256 of the selected DER bytes. No preview changes saved trust or address settings.

Submitting the location separately uses normal TLS validation. A self-signed server certificate must be valid for the hostname. For a private CA, use the root supplied by the owner. The saved trust file is shared by endpoint checks and connectors. See the [self-signed TLS test](../../../../../delivery/verification/http/connections.mjs).

## Control directory protocol

The default directory is `DATA_DIR/connections/control`. The environment variable `CONNECTION_CONTROL_DIR` can relocate it. Keep control files private. A pending status can contain a provider authorization URL.

| File | Writer | Reader behavior |
| --- | --- | --- |
| `agent.json` | Agent every two seconds | Service accepts capabilities only while the heartbeat is less than 15 seconds old |
| `request.json` | Service | Agent reads ID, profile, domain, requested Companion URL and expiry |
| `status.json` | Agent | Service treats a different ID as starting. The earlier of status and request expiry limits progress |
| `cleanup-request.json` | Service | Agent receives a separate cleanup ID, profile and deadline |
| `cleanup-status.json` | Agent | Service waits for matching succeeded or failed status. Timeout leaves saved addresses unchanged |

```mermaid
sequenceDiagram
    participant UI as Access wizard
    participant API as Service
    participant Files as Control directory
    participant Agent
    Agent->>Files: Publish heartbeat and providers
    UI->>API: Start connection
    API->>Files: Write request with ID and deadline
    API-->>UI: Return ID
    Agent->>Files: Read request and publish progress
    loop Until terminal status or cancellation
        UI->>API: Poll connection
        API->>Files: Match current request and status
        API-->>UI: Return state and optional authorization URL
    end
    alt Authorized
        UI->>API: Verify reachable origin and save access
    else Cancelled
        UI->>API: Cancel pending operation
        API->>Files: Expire request
    end
```

Cleanup rejects LAN, unavailable providers, concurrent cleanup and active authorization. The supervisor restarts a bundled agent after a two-second delay. A fresh heartbeat establishes daemon availability only. URL verification is a separate request.

## Implementation

- Implementation [server/access/connections/mod.rs](../../../../../server/access/connections/mod.rs)

**Related modules** · [Provider lifecycle and proxy](../connection_agent/README.md) · [Omni configuration lifecycle](../../integration/omni/README.md) · [Application state](../../runtime/model/README.md)

**[HTTP surface](../../routes.md)**

- `GET /api/omni/connection`
- `POST /api/omni/connection`
- `DELETE /api/omni/connection`
- `POST /api/omni/location`
- `POST /api/omni/certificate`
- `POST /api/omni/connection/finish`

## Acceptance scenario

Return a stale status from an earlier request and ensure it cannot complete the current operation. Cancel a pending request and check that a late result cannot revive it.

**Related tests** · [connections.mjs](../../../../../delivery/verification/http/connections.mjs)
