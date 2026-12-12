[Architecture](../../../README.md) / [Verification portfolio](../README.md)

# UI tour capture

## Contract

Supply fixture responses and exercise repeatable tours for both device sizes. Select check mode for navigation and responsive checks without recording.

```mermaid
flowchart LR
    n0["Synthetic API"] --> n1["Browser tour"] --> n2["Before or after recordings"]
    n1 --> n3["Layout checks"]
```

## Implementation

- Implementation [delivery/verification/capture/capture-ui.py](../../../../../delivery/verification/capture/capture-ui.py)

**Related modules** · [Application shell and page orchestration](../../../client/shell/App/README.md)

## Acceptance scenario

Run both phases with the same fixture data and viewport sizes. Inspect recordings for unexpected real account data before sharing.
