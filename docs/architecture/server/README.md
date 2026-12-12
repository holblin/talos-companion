[Architecture](../README.md)

# Companion service

## Contract

The executable serves the browser and Omni on one listener. Modules share App in process. The optional connection agent and its provider daemons run in separate processes. For the complete HTTP surface see the [route catalog](routes.md).

```mermaid
flowchart TD
    n0["HTTP requests"] --> n1["Runtime"] --> n2["Identity"]
    n1 --> n3["Access"]
    n1 --> n4["Storage"]
    n1 --> n5["Integration"]
    n5 --> n3
    n4 --> n6["Shared state"]
    n2 --> n6
    n3 --> n6
```

## Modules

- [Service runtime](runtime/README.md) — Start here for process modes, lifecycle and durable state.
- [Identity and owner access](identity/README.md) — The same user ID identifies an account across email edits and Omni sign-in.
- [Backup and recovery](storage/README.md) — The local commit is the recovery boundary.
- [Access and connector management](access/README.md) — Provider authorization, verified access and issuer activation are separate milestones.
- [Omni integration](integration/README.md) — Companion prepares configuration.

## Implementation

- Implementation [src/server/main.rs](../../../src/server/main.rs)
