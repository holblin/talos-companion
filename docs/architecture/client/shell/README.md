[Architecture](../../README.md) / [Browser application](../README.md)

# Application shell

## Contract

Status and session results determine which pages and reads are available. Preserve the server route list when changing navigation.

```mermaid
flowchart LR
    n0["Entry"] --> n1["Router"] --> n2["App"]
    n3["Destinations"] --> n1
    n2 --> n4["Query client"] --> n5["JSON transport"]
    n2 --> n6["Mutation feedback"] --> n5
```

## Modules

- [Browser entry](main/README.md) — Load Spectrum page styles and attach the shared document class.
- [Route tree](router/README.md) — Build routes from navigation destinations plus the legacy identity path.
- [Destination registry](navigation/README.md) — Define the seven named destinations and derive the View type from their keys.
- [Application shell and page orchestration](App/README.md) — Gate setup on initialization and admin queries on the signed-in role.
- [JSON transport](api/README.md) — Default to GET without a body and POST with a truthy body.
- [Query cache policy](query/README.md) — Use a shared TanStack client with 30-second query freshness and automatic retries disabled for both reads and mutations.
- [Mutation feedback](useTask/README.md) — Wrap an async action in a mutation.
