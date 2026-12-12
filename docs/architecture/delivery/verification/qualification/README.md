[Architecture](../../../README.md) / [Verification portfolio](../README.md)

# UI state qualification

## Contract

Intercept API calls with synthetic state and capture evidence under the UI review output directory. Use this suite for state and layout boundaries.

```mermaid
flowchart LR
    n0["Synthetic states"] --> n1["Playwright assertions"] --> n2["Qualification evidence"]
```

## Implementation

- Implementation [delivery/verification/qualification/verify-ui.py](../../../../../delivery/verification/qualification/verify-ui.py)

**Related modules** · [Application shell and page orchestration](../../../client/shell/App/README.md)

## Acceptance scenario

Check empty, populated and failure states against the local frontend. Treat screenshots as fixture evidence only.
