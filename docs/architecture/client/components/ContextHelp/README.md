[Architecture](../../../README.md) / [Shared UI primitives](../README.md)

# Contextual disclosure

## Contract

Render the supplied title and children in a Spectrum Disclosure. Start collapsed unless the caller requests expansion.

```mermaid
flowchart LR
    n0["Title"] --> n1["Disclosure toggle"] --> n2["Help content"]
```

## Implementation

- Implementation [web/src/client/components/ContextHelp/index.tsx](../../../../../web/src/client/components/ContextHelp/index.tsx)

**Related modules** · [Application shell and page orchestration](../../shell/App/README.md) · [Access and Omni page selection](../../access/AccessPages/README.md) · [Destination and frequency controls](../../backups/BackupSetup/README.md)

## Acceptance scenario

Toggle using the keyboard and confirm expanded state and content agree for both initial settings.

**Related tests** · [frontend.test.tsx](../../../../../web/delivery/verification/vitest/frontend.test.tsx)
