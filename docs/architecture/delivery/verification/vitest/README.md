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

- Implementation [delivery/verification/vitest/recoveryEvidence.test.tsx](../../../../../delivery/verification/vitest/recoveryEvidence.test.tsx)
- Implementation [vitest.config.ts](../../../../../vitest.config.ts)
- Implementation [delivery/verification/vitest/backupPresentation.test.tsx](../../../../../delivery/verification/vitest/backupPresentation.test.tsx)
- Implementation [delivery/verification/vitest/backupTable.test.tsx](../../../../../delivery/verification/vitest/backupTable.test.tsx)
- Implementation [delivery/verification/vitest/backups.test.tsx](../../../../../delivery/verification/vitest/backups.test.tsx)
- Implementation [delivery/verification/vitest/csp.test.tsx](../../../../../delivery/verification/vitest/csp.test.tsx)
- Implementation [delivery/verification/vitest/frontend.test.tsx](../../../../../delivery/verification/vitest/frontend.test.tsx)
- Implementation [delivery/verification/vitest/omni-bootstrap.test.tsx](../../../../../delivery/verification/vitest/omni-bootstrap.test.tsx)
- Implementation [delivery/verification/vitest/omni.test.tsx](../../../../../delivery/verification/vitest/omni.test.tsx)
- Implementation [delivery/verification/vitest/recoveryPlan.test.tsx](../../../../../delivery/verification/vitest/recoveryPlan.test.tsx)
- Implementation [delivery/verification/vitest/recoveryReadiness.test.tsx](../../../../../delivery/verification/vitest/recoveryReadiness.test.tsx)
- Implementation [delivery/verification/vitest/secret.test.tsx](../../../../../delivery/verification/vitest/secret.test.tsx)
- Implementation [delivery/verification/vitest/setup.ts](../../../../../delivery/verification/vitest/setup.ts)
- Implementation [delivery/verification/vitest/tableSorting.test.tsx](../../../../../delivery/verification/vitest/tableSorting.test.tsx)
- Implementation [delivery/verification/vitest/verifyCompanion.test.tsx](../../../../../delivery/verification/vitest/verifyCompanion.test.tsx)

**Related modules** · [Frontend compilation](../../build/web-build/README.md)

## Acceptance scenario

Run mise run web:check. Revisit the CSP assertions when updating React Aria and compare with the server hashes.

**Related tests** · [csp.test.tsx](../../../../../delivery/verification/vitest/csp.test.tsx) · [frontend.test.tsx](../../../../../delivery/verification/vitest/frontend.test.tsx)
- Implementation [delivery/verification/vitest/omniClusters.test.tsx](../../../../../delivery/verification/vitest/omniClusters.test.tsx)

- Implementation [delivery/verification/vitest/omniHostApply.test.tsx](../../../../../delivery/verification/vitest/omniHostApply.test.tsx)
