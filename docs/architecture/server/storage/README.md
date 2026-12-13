[Architecture](../../README.md) / [Companion service](../README.md)

# Backup and recovery

## Contract

The local commit is the recovery boundary. A remote warning can coexist with a valid local copy. Review [archive contents and restore order](storage.md) before changing a persisted field.

```mermaid
flowchart TD
    n0["S3 receiver"] --> n1["Receiver tree"] --> n2["Archive"]
    n3["Vault"] --> n2
    n4["Settings"] --> n5["Scheduler"] --> n2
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
