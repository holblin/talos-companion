[Architecture](../../README.md) / [Backup and recovery](README.md)

# Recovery data and commit order

Use this inventory when adding fields, changing directories or planning a move to a new host. Paths are relative to DATA_DIR unless explicitly absolute. Docker normally uses /data. A native run defaults to data.

| Live resource | Owner | In a new archive | Consequence |
| --- | --- | --- | --- |
| `state.json` | [Store](../runtime/model/README.md) | Serialized Store | Contains users, hashes, RSA signing key, client and S3 credentials, Drive grant, optional network config, integration and bootstrap settings |
| `config.json` | [Settings](settings/README.md) | Serialized settings | Restores schedule and retention. Recheck destination availability on a new host |
| `receiver/` | [Receiver](receiver/README.md) | Retained objects and filesystem metadata | Old recognized snapshots and their sidecars can be omitted by policy |
| `vault/` | [Vault](vault/README.md) | Yes | Includes supplied recovery material and saved overlay history |
| `recovery-evidence.json` | [Evidence](evidence/README.md) | No | A new installation starts with no confirmed transfers, sign-in or drill evidence and a 48-hour age limit |
| `backups/` | [Backup](backup/README.md) | No | Copy the desired archive outside the host |
| `setup-token`, `backup-passphrase` or environment equivalents | [Startup](../runtime/model/README.md) | No | Keep the original passphrase separately. Future backups use the destination installation’s passphrase |
| `connections/`, optional external control directory | [Access](../access/README.md) | No | Verify access profiles, certificates and provider enrollment again |
| `password-recovery.json`, locks, sessions, codes, OAuth state | [Identity](../identity/README.md) | No | Use fresh sessions and grants |
| `/omni-managed`, external Omni data, host configuration | [Operator](../../delivery/operations/provision/README.md) | No automatic inclusion | Preserve external data separately. Only material explicitly copied into the vault is covered there |

## Creation

```mermaid
sequenceDiagram
    participant Caller as Administrator or timer
    participant Job as Backup job
    participant Disk as Local volume
    participant Target as Optional destination
    Caller->>Job: Select destination
    Job->>Job: Serialize and validate, acquire exclusive IO
    Job->>Disk: Stream tar through age into temporary file
    alt Archive fails before commit
        Job-->>Caller: Error, skip received snapshot deletion
    else Flush, sync and persist succeed
        Job->>Disk: Expire recognized old snapshots
        Job->>Job: Release exclusive IO
        opt External destination selected
            Job->>Target: Copy committed file and apply destination policy
            Target-->>Job: Completion or error
        end
        Job->>Disk: Apply local file retention
        Job-->>Caller: File name and optional warnings
    end
```

The backup mutex serializes jobs and participating configuration changes. A blocking worker owns the exclusive IO guard while it walks the source trees. Receiver requests take a shared guard. Store is cloned for the archive. The external transfer runs after the worker releases IO. Review the [format](backup_format/README.md) and [retention rules](retention/README.md) together when changing this sequence.

## Restore

```mermaid
stateDiagram-v2
    [*] --> Fresh
    Fresh --> Staging: Setup authorization and available backup lock
    Staging --> Fresh: Invalid upload or authentication failure
    Staging --> Validated: Decrypt through EOF and validate contents
    Validated --> Swapping: Optional account override and fresh state recheck
    Swapping --> Rollback: Rename or state commit fails
    Rollback --> Fresh: Prior files restored
    Rollback --> Inspect: Rollback IO failure
    Swapping --> Initialized: Persist state and publish settings
    Initialized --> [*]
```

The multipart fields are `file`, `passphrase`, `backup_passphrase_confirmation` and optional `account`. The original archive secret opens the upload. The confirmation checks the current installation secret. Duplicate and unknown fields fail.

Staging rejects unsafe paths, duplicate entries and unsupported file types. It drains the encrypted stream past the tar end marker. State validation requires version 1, an administrator, unique IDs and emails, parseable password hashes, a valid RSA key and minimum credential lengths. An override replaces the first administrator while preserving the ID.

The commit swaps receiver, vault and config before persisting state. Error handling reverses completed swaps. This sequence spans multiple filesystem operations. A crash or a second IO failure during rollback can require operator inspection. Preserve the source archive until the restored installation has passed a login and object readback.

See [restore implementation](../../../../server/storage/backup/mod.rs), [streaming tests](../../../../delivery/verification/http/streaming.mjs) and [integration tests](../../../../delivery/verification/http/integration.mjs).
