[Architecture](../../README.md) / [Build and operations](../README.md)

# Verification portfolio

## Contract

Select suites by changed boundary. UI tours use fixtures. Protocol and restore changes also require service-level tests.

```mermaid
flowchart TD
    n0["Source"] --> n1["Architecture checks"]
    n2["Backend"] --> n3["HTTP suite"]
    n4["Frontend"] --> n5["Vitest"]
    n4 --> n6["Qualification"]
    n4 --> n7["Capture"] --> n8["Comparison"]
    n9["Container"] --> n10["Image inspection"]
    n9 --> n11["Daemon probe"]
```

## Modules

- [Image inspection](image-check/README.md) — Inspect built image contents against the requested connector variant.
- [Daemon compatibility probe](daemon-check/README.md) — Exercise the daemon API used by the Rust adapter independently of normal account login.
- [UI tour capture](capture/README.md) — Supply fixture responses and exercise repeatable tours for both device sizes.
- [UI comparison assembly](video/README.md) — Combine corresponding tour phases using the selected FFmpeg executable and review directory.
- [UI state qualification](qualification/README.md) — Intercept API calls with synthetic state and capture evidence under the UI review output directory.
- [Service integration suite](http/README.md) — Use the Node test harness and isolated data to exercise the built service.
- [Frontend test suite](vitest/README.md) — Exercise rendered workflows, presentation functions and compatibility assumptions in the frontend test harness.
- [Architecture consistency check](architecture/README.md) — Read repository paths and Markdown without starting the application.
