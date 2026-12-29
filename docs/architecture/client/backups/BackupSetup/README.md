[Architecture](../../../README.md) / [Recovery workspace](../README.md)

# Destination and frequency controls

## Contract

Collect destination-specific settings, expose connection actions and present the backup interval. Keep provider authorization separate from selecting the scheduled target. Use the server summary when presenting an existing share.

```mermaid
flowchart TD
    n0["Storage choice"] --> n1["Local settings"]
    n0 --> n2["Google authorization"]
    n0 --> n3["Network probe"]
    n4["Frequency selection"] --> n5["Schedule fields"]
    R[Count or calendar retention] --> n5
    n5 --> C[Manual and scheduled runs]
```

## Implementation

- Implementation [client/backups/BackupSetup/index.tsx](../../../../../client/backups/BackupSetup/index.tsx)

**Related modules** · [Document section](../../components/Panel/README.md) · [Access and Omni page selection](../../access/AccessPages/README.md) · [Form field adapter](../../components/Field/README.md) · [JSON transport](../../shell/api/README.md) · [Shared layout styles](../../components/layout/README.md) · [Mutation feedback](../../shell/useTask/README.md) · [Contextual disclosure](../../components/ContextHelp/README.md) · [HTTPS access and issuer selection](../../../server/access/companion_setup/README.md) · [Network share destination](../../../server/storage/network_backup/README.md) · [Archive creation and restore](../../../server/storage/backup/README.md) · [Google Drive destination](../../../server/storage/drive/README.md)

## Acceptance scenario

Attempt to save an unreachable share and display the failed probe. Return from Google consent and verify the connection state before scheduling.

**Related tests** · [network-backup.mjs](../../../../../delivery/verification/http/network-backup.mjs) · [backups.test.tsx](../../../../../delivery/verification/vitest/backups.test.tsx)
