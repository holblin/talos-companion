# Talos Companion architecture

[Project](../../README.md) · [Deployment map](deployment.svg) · [HTTP catalog](server/routes.md) · [Recovery data](server/storage/storage.md) · [Change guide](changes.md)

Start with the [Layer Zero vision](vision.md) to see why Companion runs outside the cluster and how recovery leads back to GitOps. The [recovery checks](priorities.md) connect five owner workflows to their contracts and acceptance exercises.

## Contract

Companion runs one Rust service against one writable data directory. It provides identity to Omni, receives signed S3 uploads and builds encrypted recovery archives. The administrator manages the installation through a React application served by the same process. Omni remains a separate deployment. Its database, encryption keys and node connectivity need their own recovery plan.

```mermaid
flowchart TB
    owner["Owner"] -->|private logs and volume| host["Container host"]
    user["Administrator or member"] --> ui["Browser application"]
    ui -->|session and setup APIs| service["Companion"]
    omni["Omni"] -->|OIDC and signed S3| service
    service -->|probes| omni
    host -->|runs| service
    service -->|state and archives| data[("Persistent data")]
    service -->|control files| agent["Optional connection agent"]
    agent --> cf["Cloudflare Tunnel"]
    agent --> ts["Tailscale"]
    service -->|encrypted copies| remote["Mounted directory, Drive, NFS or SMB"]
    service -.->|optional recipient lookup| github["GitHub public keys"]
```

Arrows describe requests, writes or control. Dotted lines mark optional lookups. The [deployment map](deployment.svg) shows the process and filesystem boundaries.

## Explore by responsibility

| System | Start here | Subsystems |
| --- | --- | --- |
| [Service](server/README.md) | Lifecycle, permissions and persistence | [Runtime](server/runtime/README.md) · [Identity](server/identity/README.md) · [Storage](server/storage/README.md) · [Access](server/access/README.md) · [Omni](server/integration/README.md) |
| [Browser](client/README.md) | Routes, server reads and user actions | [Shell](client/shell/README.md) · [Setup](client/setup/README.md) · [Access](client/access/README.md) · [Backups](client/backups/README.md) · [Components](client/components/README.md) |
| [Delivery](delivery/README.md) | Builds, distribution and assurance | [Build](delivery/build/README.md) · [Operations](delivery/operations/README.md) · [Verification](delivery/verification/README.md) |

Each folder describes one architectural unit. Its README is the specification. Child folders refine that unit. Leaf pages link to implementation files and describe a scenario to verify. Related tests are starting points for investigation. Scenarios may require additional tests or a manual exercise.

## Find the matching source

Remove `docs/architecture/` from a module folder path to find its source folder at the repository root.

| Specification | Implementation |
| --- | --- |
| [server/storage/backup](server/storage/backup/README.md) | [server/storage/backup/mod.rs](../../server/storage/backup/mod.rs) |
| [client/backups/BackupTable](client/backups/BackupTable/README.md) | [client/backups/BackupTable/index.tsx](../../client/backups/BackupTable/index.tsx) |
| [delivery/verification/http](delivery/verification/http/README.md) | [delivery/verification/http](../../delivery/verification/http) |
| [delivery/verification/vitest](delivery/verification/vitest/README.md) | [delivery/verification/vitest](../../delivery/verification/vitest) |

The [Rust entry point](../../server/main.rs) declares the subsystem tree. Client modules expose an `index.ts` or `index.tsx` entry. The root npm package supplies dependencies for the client and delivery tools. Vite serves the client directory and builds into `dist/client`. Project manifests, workflow definitions and deployment templates retain their tool-facing paths.

## Trace a change across boundaries

| Change | Follow this path | Property to preserve |
| --- | --- | --- |
| Add a sign-in claim | [Account model](server/runtime/model/README.md) → [OIDC](server/identity/oidc/README.md) → [Omni login](server/identity/login.md) | Existing subjects survive account edits and restore |
| Move to another hostname | [Access pages](client/access/README.md) → [Issuer selection](server/access/companion_setup/README.md) → [Omni configuration](server/integration/omni/README.md) | Verify the new origin before retiring the previous route |
| Add a destination | [Forms](client/backups/BackupSetup/README.md) → [Settings](server/storage/settings/README.md) → [Backup job](server/storage/backup/README.md) → [Retention](server/storage/retention/README.md) | A remote failure leaves a downloadable local copy |
| Change a stored field | [State](server/runtime/model/README.md) → [Archive contents](server/storage/storage.md) → [Restore wizard](client/setup/SetupWizard/README.md) | Old archives remain readable or have an explicit migration path |
| Add a connector | [Image](delivery/build/image/README.md) → [Control protocol](server/access/connections/README.md) → [Agent](server/access/connection_agent/README.md) → [Verification](delivery/verification/README.md) | Availability follows packaged capabilities and cleanup preserves unrelated resources |

## Operational boundaries

- **Host access grants recovery authority.** Treat logs, the live volume and setup credentials as private. The encrypted archive protects a separate copy. The running service reads plaintext secrets from its volume.
- **One active writer owns the volume.** The application holds an instance lock. Multiple service replicas sharing that directory are outside the current design.
- **Checks run from Companion.** A successful probe cannot establish what Omni or a Talos node can reach. Complete a real login, backup and isolated restore before relying on the installation.
- **Scope** covers application source, deployment inputs, automation and test harnesses in this repository. The public template checkout is downstream of [template generation](delivery/operations/unraid/README.md). Development assistant skills, generated dependencies and operator data are outside the product.

For a structural proposal, start with the [change guide](changes.md). For installation, use the [home setup guide](../home-setup.md).
