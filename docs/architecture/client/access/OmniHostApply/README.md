[Architecture](../../../README.md) / [Access and Omni workflows](../README.md)

# Reviewed Omni host apply

## Contract

Keep manual download available for reviewed YAML. Skip host discovery during address migration. Otherwise GET `/api/omni/host` and offer host apply only when available. Both actions require the same review approval and endpoint checks.

Explain file matching, independent host access, downtime and rollback risks before submitting. Send the reviewed download request inside `{confirmed: true, request}` only after explicit confirmation. Keep YAML out of query caches and omit raw host errors and phases from the display.

Poll every two seconds while running. Reloading the review restores status without advancing setup. Only an acknowledged request in this review followed by a fresh successful result can advance. API health still requires separate sign-in and S3 verification.

## Implementation

```mermaid
flowchart LR
  Review --> Manual[Download reviewed file]
  Review -->|Helper available| Confirm[Confirm downtime]
  Confirm --> Wait[Wait for host result]
  Wait -->|Success| Verify[Verify sign-in and backup]
  Wait -->|Failure| Inspect[Inspect rollback]
```

- Implementation [client/access/OmniHostApply/index.tsx](../../../../../client/access/OmniHostApply/index.tsx)

**Related modules** · [Connection and repair workflow](../OmniSetup/README.md) · [JSON transport](../../shell/api/README.md)

## Acceptance scenario

Cancel without posting. Confirm and wait through a restart. A failed check prompts manual rollback verification. A previous success never advances the review by itself.

**Related tests** · [omniHostApply.test.tsx](../../../../../delivery/verification/vitest/omniHostApply.test.tsx)
