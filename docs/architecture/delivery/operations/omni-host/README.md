[Parent](../README.md)

# Unraid helper launcher

## Contract

Run only on an owner-authorized host. Substitute the verified Docker digest and exact HTTPS origins. Keep the helper outside writable appdata and give Companion no Docker socket. A process lock prevents duplicate starts. The launch probe performs only a review. See [operating instructions](../../../../unraid.md).

```mermaid
flowchart LR
    UserScripts --> Lock --> PinnedImage --> PrivateBinary --> UnixSocket
    Companion --> UnixSocket --> Preview
```

## Implementation

- Implementation [delivery/operations/omni-host/start.sh](../../../../../delivery/operations/omni-host/start.sh)

## Acceptance scenario

Verify preview without mutation. Reject a changed revision or unapproved operation before updating Omni.
