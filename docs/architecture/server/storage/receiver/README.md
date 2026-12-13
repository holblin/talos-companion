[Architecture](../../../README.md) / [Backup and recovery](../README.md)

# S3 receiver

## Contract

Mount the path-style omni bucket and wildcard object routes. Initialize s3s-fs once with the stored credential pair and create the bucket lazily. Delegate signature and multipart handling to s3s. Serve the proof challenge on its own well-known route.

```mermaid
flowchart LR
    n0["Omni request"] --> n1["Initialized store"] --> n2["Shared IO guard"] --> n3["Lazy s3s service"] --> n4["Receiver directory"]
    n5["Challenge"] --> n6["S3 identity proof"]
```

Record [signed receipt](../evidence/README.md) only for successful complete writes of nonempty recognized snapshot objects. The timestamp in the key is the snapshot date. Receipt uses server time. A restored tree supplies snapshot dates without proving a fresh upload.

## Implementation

- Implementation [server/storage/receiver/mod.rs](../../../../../server/storage/receiver/mod.rs)

**Related modules** · [Application state](../../runtime/model/README.md) · [Endpoint verification](../../integration/endpoint_checks/README.md)

**[HTTP surface](../../routes.md)**

- `ANY /omni`
- `ANY /omni/{*key}`
- `GET /.well-known/talos-companion`

## Acceptance scenario

Before setup expect 503. After setup complete a signed multipart upload, reject invalid credentials and read the object again after a recovery round trip.

**Related tests** · [integration.mjs](../../../../../delivery/verification/http/integration.mjs) · [streaming.mjs](../../../../../delivery/verification/http/streaming.mjs)
