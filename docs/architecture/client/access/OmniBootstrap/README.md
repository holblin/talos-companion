[Architecture](../../../README.md) / [Access and Omni workflows](../README.md)

# New Omni configuration

## Contract

Use server-provided bootstrap state and keep pending edits distinct from generated configuration. Request the sensitive file on demand. Track live validation independently of successful generation.

```mermaid
flowchart LR
    n0["Load summary"] --> n1["Edit fields"] --> n2["Generate"] --> n3["Download YAML"]
    n2 --> n4["Check reachability"]
    n1 --> n5["Invalidate prior result"]
```

## Implementation

- Implementation [web/src/client/access/OmniBootstrap/index.tsx](../../../../../web/src/client/access/OmniBootstrap/index.tsx)

**Related modules** · [Document section](../../components/Panel/README.md) · [Form field adapter](../../components/Field/README.md) · [Shared layout styles](../../components/layout/README.md) · [JSON transport](../../shell/api/README.md) · [YAML download transport](../omniDownloads/README.md) · [Mutation feedback](../../shell/useTask/README.md) · [Omni configuration lifecycle](../../../server/integration/omni/README.md)

## Acceptance scenario

Generate a configuration, edit the address and verify the old success indication cannot certify new inputs. A failed live check must allow correction.

**Related tests** · [omni-bootstrap.mjs](../../../../../delivery/verification/http/omni-bootstrap.mjs) · [omni-bootstrap.test.tsx](../../../../../web/delivery/verification/vitest/omni-bootstrap.test.tsx) · [omni.test.tsx](../../../../../web/delivery/verification/vitest/omni.test.tsx)
