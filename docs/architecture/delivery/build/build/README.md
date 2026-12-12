[Architecture](../../../README.md) / [Build pipeline](../README.md)

# Toolchain and Rust build

## Contract

Use mise tasks to coordinate locked Cargo builds, web dependencies and checks. Preserve the lockfiles when reviewing toolchain upgrades. Run secret scanning against repository history.

```mermaid
flowchart LR
    n0["mise pins"] --> n1["Locked dependencies"] --> n2["Rust binary"]
    n0 --> n3["Web tasks"]
    n2 --> n4["Integration tests"]
```

## Implementation

- Implementation [Cargo.toml](../../../../../Cargo.toml)
- Implementation [Cargo.lock](../../../../../Cargo.lock)
- Implementation [mise.toml](../../../../../mise.toml)
- Implementation [mise.lock](../../../../../mise.lock)
- Implementation [.gitleaksignore](../../../../../.gitleaksignore)

**Related modules** · [Frontend compilation](../web-build/README.md)

## Acceptance scenario

From a clean checkout run mise run web:install, mise run check and mise run test. Check version changes in the lockfile alongside manifests.
