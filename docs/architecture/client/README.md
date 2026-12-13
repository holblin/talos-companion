[Architecture](../README.md)

# Browser application

## Contract

React owns workflow state. TanStack Router selects views, Query holds server reads and Spectrum provides controls. The server enforces permissions. See [UI decisions](../../ui-decisions.md).

```mermaid
flowchart TD
    n0["Entry"] --> n1["Shell"] --> n2["Setup"]
    n1 --> n3["Access"]
    n1 --> n4["Backups"]
    n1 --> n5["Accounts"]
    n2 --> n6["Shared components"]
    n3 --> n6
    n4 --> n6
    n1 --> n7["JSON API"]
```

## Modules

- [Application shell](shell/README.md) — Status and session results determine which pages and reads are available.
- [Setup and account forms](setup/README.md) — First-run forms use setup authorization.
- [Access and Omni workflows](access/README.md) — Keep reachability, saved access, active issuer and generated configuration distinct in the UI.
- [Recovery workspace](backups/README.md) — The list represents local archives.
- [Shared UI primitives](components/README.md) — Keep these controls independent of endpoint paths.

## Implementation

- Implementation [client/index.html](../../../client/index.html)
- Implementation [client/AGENTS.md](../../../client/AGENTS.md)
- Implementation [client/SPECTRUM-AUDIT.md](../../../client/SPECTRUM-AUDIT.md)
