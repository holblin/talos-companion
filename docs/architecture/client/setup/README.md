[Architecture](../../README.md) / [Browser application](../README.md)

# Setup and account forms

## Contract

First-run forms use setup authorization. Account edits require an administrator session. Both workflows must preserve existing subjects during an identity change.

```mermaid
flowchart LR
    n0["First run"] --> n1["Wizard"] --> n2["Passphrase confirmation"] --> n3["Setup or restore"]
    n4["Accounts"] --> n5["Editor"] --> n6["Update by ID"]
```

## Modules

- [First-run workflow](SetupWizard/README.md) — Keep create and restore inputs separate.
- [Offline recovery checklist](RecoveryPlan/README.md) — Print or save a worksheet for recovery without the original host.
- [Passphrase custody](RecoveryPassphrase/README.md) — Support saving and confirming the installation secret and optionally downloading an encrypted copy.
- [Account editor](EditAccountDialog/README.md) — Edit the selected account through the ID-specific update endpoint.
