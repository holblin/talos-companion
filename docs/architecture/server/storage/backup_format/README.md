[Architecture](../../../README.md) / [Backup and recovery](../README.md)

# Recovery envelope

## Contract

Prefix the age stream with the eight ASCII bytes TCBACKUP and version byte 2. Use scrypt work factor 16 for writing and bound decryption cost. Callers must finish the writer and consume the reader through EOF to detect truncation.

```mermaid
flowchart LR
    n0["Tar bytes"] --> n1["Age scrypt writer"] --> n2["Versioned stream"]
    n2 --> n3["Magic and KDF check"] --> n4["Authenticated reader"] --> n5["Staging"]
```

## Implementation

- Implementation [src/server/storage/backup_format/mod.rs](../../../../../src/server/storage/backup_format/mod.rs)

**Related modules** · [Archive creation and restore](../backup/README.md)

## Acceptance scenario

Round-trip data beyond one chunk. Reject an unknown version, non-passphrase envelope, wrong key and truncated ciphertext before installing any restored state.

**Related tests** · [streaming.mjs](../../../../../delivery/verification/http/streaming.mjs)
