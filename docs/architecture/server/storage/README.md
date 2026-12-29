[Architecture](../../README.md) / [Companion service](../README.md)

# Backup and recovery

## Contract

The local commit is the recovery boundary. A remote warning can coexist with a valid local copy. Review [archive contents and restore order](storage.md) before changing a persisted field.

```mermaid
flowchart TD
    n0["S3 receiver"] --> n1["Receiver tree"] --> n2["Archive"]
    n3["Vault"] --> n2
    n4["Settings"] --> n5["Scheduler"] --> C[Coordinator]
    UI[Back up now] --> C
    C -->|Optional| Fresh[Request and verify fresh cluster uploads]
    Fresh --> n0
    C -->|Optional| Host[Offline Omni host capture]
    Host --> n2
    C --> n2
    n2 --> n6["Local commit"] --> n7["Transfer"]
    n7 --> n8["Drive"]
    n7 --> n9["Network share"]
    n7 --> n10["Mounted path"]
    n6 --> n11["Retention"]
    n2 --> n12["Restore staging"]
    n0 --> n13["Recovery evidence"]
    n6 --> n13
    n7 --> n13
```

## Modules

- [Recovery evidence](evidence/README.md) — Record copies, warnings and signed uploads independently of restored state.
- [S3 receiver](receiver/README.md) — Mount the path-style omni bucket and wildcard object routes.
- [Recovery material vault](vault/README.md) — Accept a single named multipart credential file up to 16 MiB.
- [Backup schedule](settings/README.md) — Default to local every 86400 seconds with seven recovery files and thirty snapshots per cluster.
- [Archive creation and restore](backup/README.md) — Serialize creation with the backup lock.
- [Recovery envelope](backup_format/README.md) — Prefix the age stream with the eight ASCII bytes TCBACKUP and version byte 2.
- [Retention policy](retention/README.md) — Zero disables the corresponding pruning policy.
- [Google Drive destination](drive/README.md) — Require a configured OAuth client and a verified HTTPS callback origin.
- [Network share destination](network_backup/README.md) — Use native NFSv3 or SMB clients.

- [Backup coordinator](coordinator/README.md)

## Why separate containers

Companion provides identity and backup storage while Omni is unavailable. Running both daemons in one image would require supervision and couple their upgrades. Keep independent images and lifecycle boundaries. Omni requests use its authenticated API. The optional host helper accepts no commands or configuration writes and has no route to change authentication or S3 settings. A future configuration operation would need a separately reviewed diff, preserved original, health checks and rollback.

### Configuration ownership

Keep one source of truth per setting. Companion can prepare the OIDC issuer, client credentials, scopes and callback, and configure the S3 receiver and bucket. The operator owns advertised addresses, machine and Kubernetes endpoints, account UUID, storage, certificates and unrelated authentication choices. Continue using reviewed configuration files for restart-bound changes. Service accounts used to trigger snapshots do not authorize configuration edits.

A future host apply operation should compare the reviewed file digest with the live file, reject drift, write only approved fields atomically and preserve a private rollback copy. Verify the API, a real sign-in and a signed test upload before retiring the previous credentials. Keep an independent path to the host if either application fails.
