[Architecture](../../../README.md) / [Backup and recovery](../README.md)

# Google Drive destination

## Contract

Require a configured OAuth client and a verified HTTPS callback origin. Check pending authorization state and expiry, then store the grant and folder. Refresh access for resumable uploads in 8 MiB chunks. Scope cleanup to eligible recovery files in the target folder.

```mermaid
flowchart LR
    n0["Verified HTTPS origin"] --> n1["OAuth state"] --> n2["Google callback"] --> n3["Store refresh token"]
    n4["Local archive"] --> n5["Resumable upload"] --> n6["Remote pruning"]
```

## Implementation

- Implementation [src/server/storage/drive/mod.rs](../../../../../src/server/storage/drive/mod.rs)

**Related modules** · [Connector control protocol](../../access/connections/README.md) · [Application state](../../runtime/model/README.md) · [Setup, sessions and accounts](../../identity/auth/README.md)

**[HTTP surface](../../routes.md)**

- `POST /api/drive`
- `POST /api/drive/connect`
- `GET /oauth/google/callback`

## Acceptance scenario

Reject an expired callback. Upload a file spanning several chunks and verify the final range and preservation of unrelated files. Propagate transfer errors to the backup warning path.

**Related tests** · [integration.mjs](../../../../../delivery/verification/http/integration.mjs)
