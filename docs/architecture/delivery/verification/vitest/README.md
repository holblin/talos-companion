[Architecture](../../../README.md) / [Verification portfolio](../README.md)

# Frontend test suite

## Contract

Exercise rendered workflows, presentation functions and compatibility assumptions in the frontend test harness. Keep fixture responses consistent with the HTTP contracts.

```mermaid
flowchart LR
    n0["Vitest configuration"] --> n1["Shared setup"] --> n2["Component and utility tests"]
    n3["Pinned dependency sources"] --> n4["CSP assertions"]
```

## Implementation

- Implementation [web/vitest.config.ts](../../../../../web/vitest.config.ts)
- Implementation [web/delivery/verification/vitest/backupPresentation.test.tsx](../../../../../web/delivery/verification/vitest/backupPresentation.test.tsx)
- Implementation [web/delivery/verification/vitest/backupTable.test.tsx](../../../../../web/delivery/verification/vitest/backupTable.test.tsx)
- Implementation [web/delivery/verification/vitest/backups.test.tsx](../../../../../web/delivery/verification/vitest/backups.test.tsx)
- Implementation [web/delivery/verification/vitest/csp.test.tsx](../../../../../web/delivery/verification/vitest/csp.test.tsx)
- Implementation [web/delivery/verification/vitest/frontend.test.tsx](../../../../../web/delivery/verification/vitest/frontend.test.tsx)
- Implementation [web/delivery/verification/vitest/omni-bootstrap.test.tsx](../../../../../web/delivery/verification/vitest/omni-bootstrap.test.tsx)
- Implementation [web/delivery/verification/vitest/omni.test.tsx](../../../../../web/delivery/verification/vitest/omni.test.tsx)
- Implementation [web/delivery/verification/vitest/recoveryReadiness.test.tsx](../../../../../web/delivery/verification/vitest/recoveryReadiness.test.tsx)
- Implementation [web/delivery/verification/vitest/secret.test.tsx](../../../../../web/delivery/verification/vitest/secret.test.tsx)
- Implementation [web/delivery/verification/vitest/setup.ts](../../../../../web/delivery/verification/vitest/setup.ts)
- Implementation [web/delivery/verification/vitest/tableSorting.test.tsx](../../../../../web/delivery/verification/vitest/tableSorting.test.tsx)
- Implementation [web/delivery/verification/vitest/verifyCompanion.test.tsx](../../../../../web/delivery/verification/vitest/verifyCompanion.test.tsx)

**Related modules** · [Frontend compilation](../../build/web-build/README.md)

## Acceptance scenario

Run mise run web:check. Revisit the CSP assertions when updating React Aria and compare with the server hashes.

**Related tests** · [csp.test.tsx](../../../../../web/delivery/verification/vitest/csp.test.tsx) · [frontend.test.tsx](../../../../../web/delivery/verification/vitest/frontend.test.tsx)
