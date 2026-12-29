[Parent](../README.md)

# Manual cluster backups

## Contract

The caller supplies a verified HTTPS origin and a service account with inventory access to **every cluster** and permission to read, create and update manual backup requests. Companion cannot detect clusters hidden from both lists by access policies.

The [request function](../../../../../server/integration/cluster_backup/mod.rs) runs the bundled client in a temporary home. It clears inherited environment variables, passes the key only in the child environment, uses the configured origin CA when present and suppresses diagnostics. The whole operation has a 35-second deadline. Each inventory stream is limited to 8 MiB.

```mermaid
sequenceDiagram
    participant Caller
    participant Companion
    participant Omni
    Caller->>Companion: Request fresh backups
    Companion->>Omni: List Clusters and ClusterUUIDs
    Companion->>Companion: Require a nonempty one-to-one match by resource ID
    Companion->>Omni: Apply one ephemeral EtcdManualBackup per cluster
    Omni-->>Companion: Apply result
    Companion-->>Caller: UUID and name pairs on success
```

## Implementation

- Implementation [server/integration/cluster_backup/mod.rs](../../../../../server/integration/cluster_backup/mod.rs)

Omni v1.14.2 [maps cluster IDs to UUID resources](https://github.com/siderolabs/omni/blob/v1.14.2/internal/backend/runtime/omni/controllers/omni/cluster/uuid.go). The [JSON writer](https://github.com/siderolabs/omni/blob/v1.14.2/client/pkg/omnictl/output/json.go) emits successive objects. The [apply command](https://github.com/siderolabs/omni/blob/v1.14.2/client/pkg/omnictl/apply.go) reads multiple YAML documents and creates or updates each resource in order.

Each [manual request](https://github.com/siderolabs/omni/blob/v1.14.2/client/pkg/omni/resources/omni/etcd_manual_backup.go) uses the cluster name as its ID in the ephemeral namespace. [COSI YAML decoding](https://github.com/cosi-project/runtime/blob/v1.17.1/pkg/resource/protobuf/spec.go) maps the Go field `BackupAt` to `spec.backupat` with protobuf timestamp fields `seconds` and `nanos`. Keep clocks synchronized. The [controller](https://github.com/siderolabs/omni/blob/v1.14.2/internal/backend/runtime/omni/controllers/omni/etcd_backup.go) ignores repeated timestamps and requests ten minutes or more away from its clock.

## Acceptance scenario

Reject malformed, duplicate, missing or tearing-down resources before applying anything. An apply error or timeout can leave some requests accepted. Inspect Omni before retrying. After success, require a fresh upload for every returned UUID before declaring the backup complete.
