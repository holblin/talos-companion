[Parent](../README.md)

# Omni automation account

## Contract

Inventory defaults to a dedicated Reader. An administrator can instead enroll one dedicated companion-automation Admin service account with a single active key. Check the name, signed access, role and expiration using the pinned omnictl client. Keep the encrypted key and rotation metadata in the private local omni-reader.age file for compatibility. Bind automation to both the saved HTTPS origin and Companion issuer. The backup plan can reference this credential without another secret. Only explicitly enabled snapshot requests use it. Interactive OIDC login and S3 upload credentials remain separate.

```mermaid
flowchart TD
    Owner -->|Confirm Admin access| Validate
    Validate --> Vault[Encrypted credential]
    Vault --> Inventory
    Vault -->|Opt-in| Snapshots
    Vault -->|Startup and every six hours| Due{Within 30 days?}
    Due -->|Yes| Check[Confirm original key and Admin role]
    Check --> Renew[Register a 365 day replacement]
    Renew --> Verify{New key lists both expected keys?}
    Verify -->|Yes| Store[Atomic save and read back]
    Store --> Revoke[Revoke previous key ID]
    Verify -->|No| Review[Keep original and inspect Omni]
```

Serialize renewal with backup and credential changes. An expired key, changed address, changed issuer, ambiguous key set or missing Admin authorization prevents automatic renewal. On interruption inspect the service account before retrying. A replacement may already exist in Omni. If the active key is uncertain, revoke the dedicated account in Omni and repeat enrollment. Forgetting local access alone does not revoke remote keys. Protect appdata and the passphrase as Admin credentials. A compromised Companion host can use this authority.

## Acceptance

Check expiry boundaries, dedicated identity, list parsing, unexpected keys, replacement expiry and explicit enrollment. Rehearse interrupted renewal on a disposable Omni instance before relying on unattended recovery.

- Implementation [server/integration/omni_account/mod.rs](../../../../../server/integration/omni_account/mod.rs)
