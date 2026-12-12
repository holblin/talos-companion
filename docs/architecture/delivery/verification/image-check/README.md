[Architecture](../../../README.md) / [Verification portfolio](../README.md)

# Image inspection

## Contract

Inspect built image contents against the requested connector variant. Keep artifact inspection separate from runtime health checks.

```mermaid
flowchart LR
    n0["Image archive"] --> n1["Layer inspection"] --> n2["Expected contents"] --> n3["Pass or failure"]
```

## Implementation

- Implementation [delivery/verification/image-check/verify_image.py](../../../../../delivery/verification/image-check/verify_image.py)

**Related modules** · [Container runtime](../../build/image/README.md)

## Acceptance scenario

Compare minimal and full images. A variant containing an unexpected connector must fail inspection.
