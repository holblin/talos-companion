[Parent](../README.md)

# Offline Omni capture

## Contract

Optional single-host Linux helper with a pinned container and validated bind mounts. The host operator must opt in. Companion never receives Docker API access. A request carries only a UUID. The host chooses all paths and the container independently of request contents.

```mermaid
flowchart LR
    R[Fresh UUID] --> V[Verify container and bind mounts]
    V --> S[Graceful stop]
    S --> C[Capture regular files]
    C --> B[Restart pinned container]
    C -->|Error| B
    B -->|Clean capture and running| T[Publish private TAR]
    B -->|Failure| F[Report failure]
```

Use the operator guide below for offline recovery and failure handling. Test only with the included mock Docker interface.

## Implementation

- Implementation [delivery/operations/omni-capture/capture.py](../../../../../delivery/operations/omni-capture/capture.py)
- Implementation [delivery/operations/omni-capture/test_capture.py](../../../../../delivery/operations/omni-capture/test_capture.py)
- Implementation [delivery/operations/omni-capture/README.md](../../../../../delivery/operations/omni-capture/README.md)
