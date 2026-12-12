[Architecture](../../../README.md) / [Verification portfolio](../README.md)

# Daemon compatibility probe

## Contract

Exercise the daemon API used by the Rust adapter independently of normal account login. Revisit the script alongside daemon upgrades.

```mermaid
flowchart LR
    n0["Pinned daemon"] --> n1["LocalAPI requests"] --> n2["Compatibility assertions"]
```

## Implementation

- Implementation [delivery/verification/daemon-check/verify_tailscale_api.py](../../../../../delivery/verification/daemon-check/verify_tailscale_api.py)

**Related modules** · [Tailscale LocalAPI](../../../server/access/tailscale/README.md)

## Acceptance scenario

Check the pinned binary against the calls used by the adapter. Keep test state isolated from an enrolled device.
