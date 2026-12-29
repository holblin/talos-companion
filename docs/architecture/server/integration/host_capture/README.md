[Omni integration](../README.md)

# Omni cold capture

## Contract

The caller verifies the exact running Docker container and its bind sources, supplies a private empty staging file outside the binds, and provides callbacks that confirm a clean stop and a successful restart. The Linux implementation uses Rust and procfs. It runs no Docker commands or Python scripts.

The uncompressed tar keeps each bind destination as a relative directory. A single `/config` bind must contain `data/etcd` and `omni.asc`, archived as `config/data/etcd` and `config/omni.asc`. Separate `/config` and `/data` binds may also include `/keys`, `/certs` and `/managed`.

Before stopping, capture pins each directory component with Linux `O_PATH | O_NOFOLLOW` and rejects overlapping roots. After stopping, it rechecks root identities and walks sorted names relative to pinned descriptors. Only directories and singly linked regular files on the source device are accepted. Reads use the pinned inode through `/proc/self/fd`. Short reads and observed metadata changes fail capture. Keep other writers and mount changes excluded throughout capture. These checks cannot provide a filesystem snapshot or detect every same-device bind.

After any stop attempt, capture calls start once, including on errors and panic unwinding. Successful capture requires tar finalization, file sync and successful restart. The caller must discard staging on failure and protect the plaintext archive and private key. Process termination or host failure requires independent recovery.

Inline Linux tests use temporary files and mock callbacks. They cover both archive layouts, unsafe entries, source replacement, overlapping binds and callback failures.

```mermaid
flowchart LR
  Pin[Pin approved bind mounts] --> Stop[Clean stop]
  Stop --> TAR[Stream private TAR]
  TAR --> Start[Restart even on failure]
  Start -->|Success| Commit[Hand off to archive writer]
```

## Implementation

- Implementation [server/integration/host_capture/mod.rs](../../../../../server/integration/host_capture/mod.rs)
