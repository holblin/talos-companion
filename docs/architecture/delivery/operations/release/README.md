[Architecture](../../../README.md) / [Deployment and publishing](../README.md)

# Image release

## Contract

Serialize manual releases. Validate the version and Docker Hub namespace and require credentials when publishing. Gate publication on verification and an explicit publish input.

```mermaid
flowchart LR
    n0["Manual inputs"] --> n1["Validate version and account"] --> n2["Reusable CI"] --> n3["Prepare variants"]
    n3 --> n4["Opt in publication"]
```

## Implementation

- Implementation [.github/workflows/release.yml](../../../../../.github/workflows/release.yml)
- Implementation [deploy/dockerhub-description.md](../../../../../deploy/dockerhub-description.md)

**Related modules** · [Continuous verification](../ci/README.md) · [Container runtime](../../build/image/README.md)

## Acceptance scenario

Inspect a dry run with publish disabled for absence of registry writes. Compare version, commit and latest tag suffixes across all variants before release.
