[Omni integration](../README.md)

# Host configuration transaction

## Contract

Linux root calls `apply` with a trusted local config path, a fresh private rollback path, the lowercase SHA-256 of the exact live bytes, reviewed YAML and two callbacks. Keep both directory trees under trusted control. The live file must be a single-link regular file with owner-only read/write permissions or stricter. Direct parent directories cannot be group- or world-writable. Symlinks and parent traversal are rejected.

The engine compares plain YAML mappings up to 256 KiB. It permits a bare canonical HTTPS OIDC origin, nonempty client credentials, the fixed OpenID, email and profile scopes, enabling OIDC and S3, disabling Auth0, SAML and WebAuthn, and removing the local backup path. All other values must match, including services and the advertised address. The caller verifies the intended issuer and target.

The engine locks the config directory against concurrent transactions, stages both versions with the original owner, group and mode, then saves the exact original bytes without overwriting a rollback file. It rechecks the live file before atomic rename, restarts and calls the health callback once after a successful restart. The caller owns timeouts. On failure it checks the installed file before restoring and restarting, and returns an error even after successful recovery. Keep the backup for manual recovery.

The lock is advisory. Stop independent writers during replacement because a writer ignoring the lock can race the final check and rename. If drift is detected, inspect the live file and the private backup before retrying.

```mermaid
flowchart LR
  Reviewed[Check digest and changes] --> Save[Save original privately]
  Save --> Replace[Atomic rename]
  Replace --> Restart[Restart and verify]
  Restart -->|Failure with unchanged file| Restore[Restore and restart]
  Restart -->|Drift| Stop[Stop for manual recovery]
```

## Implementation

- Implementation [server/integration/host_transaction/mod.rs](../../../../../server/integration/host_transaction/mod.rs)
