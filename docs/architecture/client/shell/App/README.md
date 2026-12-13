[Architecture](../../../README.md) / [Application shell](../README.md)

# Application shell and page orchestration

## Contract

Gate setup on initialization and admin queries on the signed-in role. Coordinate login, recovery, logout, account management, password changes, OIDC settings, backup actions and vault operations. Keep route selection consistent with current access.

```mermaid
flowchart TD
    n0["Status"] --> n1["Setup wizard"]
    n0 --> n2["Session lookup"] --> Gate{HTTP with HTTPS required?}
    Gate -->|Yes| Links[Choose a shared HTTPS origin]
    Gate -->|No| n3["Sign in"]
    n3 --> Cookie[Confirm current account via session lookup]
    n2 --> n4["Member actions"]
    n2 --> n5["Admin queries"] --> n6["Feature pages"]
    n3 --> n7["Owner recovery"]
```

Overview summarizes [recovery evidence](../../backups/RecoveryEvidence/README.md). Backups exposes the full report and [printable recovery plan](../../setup/RecoveryPlan/README.md). Omni configuration shows [recovery checks](../../access/OmniMilestones/README.md). These views require administrator access. Sign-out clears administrator query data.

On HTTP show a warning. Replace both credential and recovery forms when the issuer requires secure cookies. Links preserve only the known application route and drop query strings and fragments. Never navigate automatically. A successful login must resolve the same account through `/api/me` before opening admin queries or resuming authorization.

## Implementation

- Implementation [client/shell/App/index.tsx](../../../../../client/shell/App/index.tsx)

**Related modules** · [Document section](../../components/Panel/README.md) · [Shared layout styles](../../components/layout/README.md) · [Destructive action confirmation](../../components/RemoveAction/README.md) · [Account editor](../../setup/EditAccountDialog/README.md) · [Single file selection](../../components/FilePicker/README.md) · [Destination and frequency controls](../../backups/BackupSetup/README.md) · [Form field adapter](../../components/Field/README.md) · [Credential display](../../components/Secret/README.md) · [Table sorting](../../components/tableSorting/README.md) · [Destination registry](../navigation/README.md) · [Query cache policy](../query/README.md) · [Mutation feedback](../useTask/README.md) · [JSON transport](../api/README.md) · [Query feedback](../../components/QueryNotice/README.md) · [Recovery summary](../../backups/RecoveryReadiness/README.md) · [Contextual disclosure](../../components/ContextHelp/README.md) · [Backup display values](../../backups/backupPresentation/README.md) · [First-run workflow](../../setup/SetupWizard/README.md) · [Access and Omni page selection](../../access/AccessPages/README.md) · [Recovery file table](../../backups/BackupTable/README.md) · [Setup, sessions and accounts](../../../server/identity/auth/README.md) · [Owner recovery](../../../server/identity/recovery/README.md) · [Process and HTTP routing](../../../server/runtime/main/README.md) · [Backup schedule](../../../server/storage/settings/README.md) · [Omni identity provider](../../../server/identity/oidc/README.md) · [Archive creation and restore](../../../server/storage/backup/README.md) · [Recovery material vault](../../../server/storage/vault/README.md)

## Acceptance scenario

Load the accounts URL as a member and check privileged data is unavailable. Sign out after viewing credentials and confirm the sign-in surface replaces the admin view.

**Related tests** · [accounts.mjs](../../../../../delivery/verification/http/accounts.mjs) · [frontend.test.tsx](../../../../../delivery/verification/vitest/frontend.test.tsx)
