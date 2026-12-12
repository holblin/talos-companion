[Architecture](../../../README.md) / [Verification portfolio](../README.md)

# Architecture consistency check

## Contract

Read repository paths and Markdown without starting the application. Require one documented owner per implementation file in scope, matching source and specification folders, navigable parent pages and an accurate method and handler catalog. The HTTP schema fixtures belong to the HTTP suite. Tool-specific manifests and deployment assets use explicit ownership links.

```mermaid
flowchart LR
    n0["Git inventory"] --> n1["Ownership check"]
    n2["Markdown tree"] --> n3["Link and diagram checks"]
    n4["Axum registrations"] --> n5["Route comparison"]
```

## Implementation

- Implementation [delivery/verification/architecture/check_architecture.py](../../../../../delivery/verification/architecture/check_architecture.py)

**Related modules** · [Process and HTTP routing](../../../server/runtime/main/README.md) · [S3 receiver](../../../server/storage/receiver/README.md)

## Acceptance scenario

Run python delivery/verification/architecture/check_architecture.py from the checkout. A missing module, broken relative link or changed documented route must produce a failing exit status.
