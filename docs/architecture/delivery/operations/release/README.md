[Architecture](../../../README.md) / [Deployment and publishing](../README.md)

# Image release

## Contract

Serialize manual releases. Validate the version and Docker Hub namespace and require credentials when publishing. Match the requested tag to Cargo, npm, lockfiles, workflow default, installation docs, example, Compose, generated Unraid bundle and helper. Gate publication on verification and an explicit publish input.

```mermaid
flowchart LR
    n0["Manual inputs"] --> n1["Validate version and account"] --> n2["Reusable CI"] --> n3["Check requested tag and final bundle"]
    n3 --> n4["Opt in publication"]
```

## Implementation

- Implementation [.github/workflows/release.yml](../../../../../.github/workflows/release.yml)
- Implementation [deploy/dockerhub-description.md](../../../../../deploy/dockerhub-description.md)

**Related modules** · [Continuous verification](../ci/README.md) · [Container runtime](../../build/image/README.md)

## Acceptance scenario

Try a different input version and verify that the template job fails before publication. Inspect a dry run with publish disabled for absence of registry writes. Compare version, commit and latest tag suffixes across all variants before release.
