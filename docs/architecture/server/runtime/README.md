[Architecture](../../README.md) / [Companion service](../README.md)

# Service runtime

## Contract

Start here for process modes, lifecycle and durable state. Keep secret-bearing reads behind authorization and avoid serializing Memory.

```mermaid
flowchart LR
    n0["Startup"] --> n1["App state"] --> n2["HTTP router"]
    n1 --> n3["Schedule loop"]
    n0 --> n4["Connector supervision"]
    n2 --> n5["Response policy"]
```

## Modules

- [Process and HTTP routing](main/README.md) — Dispatch special modes before loading the serving instance.
- [Application state](model/README.md) — Hold an exclusive instance lock for the process lifetime.
