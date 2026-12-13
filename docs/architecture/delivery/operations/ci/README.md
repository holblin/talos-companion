[Architecture](../../../README.md) / [Deployment and publishing](../README.md)

# Continuous verification

## Contract

Check secrets, template generation, release version consistency, shell syntax, [architecture consistency](../../verification/architecture/README.md), web and Rust builds, tests and connector variants. Keep the workflow callable by the release job.

```mermaid
flowchart TD
    n0["Push or PR or workflow call"] --> n1["Secret scan"]
    n0 --> n2["Generate bundle and compare release pins"]
    n0 --> n3["Application checks"]
    n0 --> n4["Image matrix"]
```

## Implementation

- Implementation [.github/workflows/ci.yml](../../../../../.github/workflows/ci.yml)

**Related modules** · [Service integration suite](../../verification/http/README.md) · [Frontend test suite](../../verification/vitest/README.md) · [Image inspection](../../verification/image-check/README.md) · [Daemon compatibility probe](../../verification/daemon-check/README.md) · [Unraid template distribution](../unraid/README.md)

## Acceptance scenario

Introduce a failing check in a test branch and confirm release verification cannot pass. Review all four image jobs individually.
