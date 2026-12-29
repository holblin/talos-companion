[Architecture](../../../README.md) / [Backup and recovery](../README.md)

# Recovery material vault

## Contract

Accept a single named multipart credential file up to 16 MiB. Enforce safe names on upload, download and removal. Persist through a temporary file. Files remain sensitive on the live volume and are included under vault in the encrypted archive.

```mermaid
flowchart LR
    n0["Admin upload"] --> n1["Filename and size checks"] --> n2["Temporary file"] --> n3["Vault"]
    n3 --> n4["Admin download"]
    n3 --> n5["Archive"]
```

## Implementation

- Implementation [server/storage/vault/mod.rs](../../../../../server/storage/vault/mod.rs)

**Related modules** · [Setup, sessions and accounts](../../identity/auth/README.md) · [Application state](../../runtime/model/README.md)

**[HTTP surface](../../routes.md)**

- `GET /api/vault`
- `POST /api/vault`
- `GET /api/vault/{name}`
- `DELETE /api/vault/{name}`

## Acceptance scenario

Reject a leading dot, a traversal name and an oversized file. After a valid upload, verify the bytes survive restore and that deletion removes the live entry.

**Related tests** · [integration.mjs](../../../../../delivery/verification/http/integration.mjs)

## Coordinated backups

The reserved omni-host- prefix identifies opaque host captures restored from recovery archives. Admin downloads stream files without loading the database into memory. The 16 MiB upload limit still applies to manually supplied files.
