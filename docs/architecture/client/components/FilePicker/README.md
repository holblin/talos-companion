[Architecture](../../../README.md) / [Shared UI primitives](../README.md)

# Single file selection

## Contract

Forward accepted types and disabled state. Report the first file or null and announce the current filename via a status region. Upload and validation belong to the parent and server.

```mermaid
flowchart LR
    n0["Trigger"] --> n1["File list"] --> n2["First file or null"] --> n3["Parent state"] --> n4["Status label"]
```

## Implementation

- Implementation [web/src/client/components/FilePicker/index.tsx](../../../../../web/src/client/components/FilePicker/index.tsx)

**Related modules** · [Application shell and page orchestration](../../shell/App/README.md) · [First-run workflow](../../setup/SetupWizard/README.md) · [Connection and repair workflow](../../access/OmniSetup/README.md)

## Acceptance scenario

Select a long filename then clear the controlled value. Verify the status changes and that the trigger does not submit its parent form.

**Related tests** · [frontend.test.tsx](../../../../../web/delivery/verification/vitest/frontend.test.tsx)
