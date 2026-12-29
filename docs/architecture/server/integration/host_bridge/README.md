[Omni integration](../README.md)

# Reviewed host exchange

## Contract

An authenticated administrator submits the reviewed request with explicit restart approval. Reject migrations, unknown origins and stale revisions. Recheck Companion, Omni and the S3 path before staging the generated YAML. Keep the operation serialized with backups. Confirm HTTPS and revalidate the revision before registering the callback and acknowledging the restart. Revert the callback if the host reports failure and the callback has not changed independently. Only record success after the host completes. Inspect both sides if the exchange is interrupted.

- `GET /api/omni/host`
- `POST /api/omni/host`

```mermaid
sequenceDiagram
  participant A as Administrator
  participant C as Companion
  participant H as Host process
  participant O as Omni
  A->>C: Confirm reviewed revision
  C->>H: Private request with original digest and pinned origins
  H->>H: Check file and allowed fields, save rollback
  H->>O: Restart
  H->>C: Restarted
  C->>O: Check trusted HTTPS response
  alt Healthy and revision still valid
    C->>H: Confirm callback and health
    H->>C: Complete
  else Restart or verification failure
    H->>O: Restore original if unchanged and restart
    H->>C: Report failure
  end
```

## Implementation

- Implementation [server/integration/host_bridge/mod.rs](../../../../../server/integration/host_bridge/mod.rs)
