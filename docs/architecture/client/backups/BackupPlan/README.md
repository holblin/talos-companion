[Parent](../README.md)

# Backup plan

## Contract

An administrator sees a single manual action, the configured frequency and destinations, and the latest run above the unified history. The scope editor explicitly distinguishes retained uploads from fresh requests. The host option is disabled without its private mount. Saving a plan with host capture requires downtime consent.

```mermaid
flowchart TD
  A[Backups] --> P[Scope and schedule summary]
  P --> E[Choose what to back up]
  E -->|Save| API[Admin plan API]
  P -->|Back up now| B[Start background run]
  B --> Q[Poll every two seconds]
  Q -->|Complete or failed| H[Refresh history and evidence]
```

Never populate the form with a stored credential. Keep errors and remote warnings visible. Changing the address requires a replacement key.

## Implementation

- Implementation [client/backups/BackupPlan/index.tsx](../../../../../client/backups/BackupPlan/index.tsx)

When automation is connected, saving a fresh-snapshot plan references the shared account. Never put its key in the browser or duplicate it in the plan.
