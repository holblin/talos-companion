[Architecture](../../../README.md) / [Backup and recovery](../README.md)

# Backup schedule

## Contract

Default to local every 86400 seconds with seven recovery files and thirty snapshots per cluster. Accept intervals of 60 through 31536000 seconds and counts up to one million. Check enabled destination prerequisites before publishing edits under the backup lock. Disabled timers wait for changes.

```mermaid
flowchart TD
    n0["Admin update"] --> n1["Validate destination"] --> n2["Persist config"] --> n3["Watch channel"] --> n4["Restart timer"]
    n4 --> n5["Initialized store"] --> n6["Backup job"]
```

Scheduled jobs mark their [outcomes](../evidence/README.md) as scheduled and log partial success warnings as well as failures. The snapshot age limit is an installation-local monitoring preference, independent of the export interval.

## Implementation

- Implementation [server/storage/settings/mod.rs](../../../../../server/storage/settings/mod.rs)

**Related modules** · [Archive creation and restore](../backup/README.md) · [Retention policy](../retention/README.md) · [Setup, sessions and accounts](../../identity/auth/README.md)

**[HTTP surface](../../routes.md)**

- `GET /api/settings`
- `POST /api/settings`

## Acceptance scenario

Change the interval while waiting and verify the timer restarts. Reject an enabled unconfigured network target without publishing the change. Skip work while uninitialized.

**Related tests** · [integration.mjs](../../../../../delivery/verification/http/integration.mjs) · [network-backup.mjs](../../../../../delivery/verification/http/network-backup.mjs)

## Coordinated backups

The backup timer invokes the same coordinator as Back up now. Optional calendar retention defaults to seven daily, four weekly and twelve monthly periods when selected. Scope, encrypted credentials and downtime consent stay local to the installation.
