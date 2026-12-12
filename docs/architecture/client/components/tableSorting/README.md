[Architecture](../../../README.md) / [Shared UI primitives](../README.md)

# Table sorting

## Contract

Use numeric subtraction or the en-US numeric collator. Keep null, undefined and non-finite numbers last in either direction. Copy the input before sorting.

```mermaid
flowchart LR
    n0["Descriptor"] --> n1["Column accessor"] --> n2["Compare raw values"] --> n3["Sorted copy"]
    n4["Unknown column"] --> n5["Unchanged copy"]
```

## Implementation

- Implementation [web/src/client/components/tableSorting/index.ts](../../../../../web/src/client/components/tableSorting/index.ts)

**Related modules** · [Application shell and page orchestration](../../shell/App/README.md) · [Recovery file table](../../backups/BackupTable/README.md)

## Acceptance scenario

Sort descending with missing values and confirm missing rows stay last and the original array is unchanged.

**Related tests** · [tableSorting.test.tsx](../../../../../web/delivery/verification/vitest/tableSorting.test.tsx)
