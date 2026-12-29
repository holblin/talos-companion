[Architecture](../../README.md) / [Browser application](../README.md)

# Access and Omni workflows

## Contract

Keep reachability, saved access, active issuer and generated configuration distinct in the UI.

```mermaid
flowchart TD
    n0["Access catalog"] --> n1["URL actions"]
    n1 --> n7["Network repair and owner rehearsal"]
    n0 --> n2["Connection wizard"] --> n3["Retry verification"]
    n0 --> n4["Bootstrap"] --> n5["YAML download"]
    n6["Existing Omni"] --> n5
    n5 --> n8["Review milestones"]
```

## Modules

- [Omni setup progress](OmniProgress/README.md) — Show the live step and resume the current review.

- [Omni recovery checks](OmniMilestones/README.md) — Distinguish observed results from owner confirmations.
- [Access and Omni page selection](AccessPages/README.md) — Load the shared access catalog and distinguish public URL administration from configuring Omni.
- [Public URL administration](PublicUrls/README.md) — Match checks to saved access entries and identify the active issuer.
- [Network repair and rehearsal](NetworkRepair/README.md) — Recover local access and track independent owner checks without activating an issuer.
- [Reviewed Omni host apply](OmniHostApply/README.md) — Confirm a reviewed replacement and monitor host recovery.
- [Connection and repair workflow](OmniSetup/README.md) — Coordinate LAN, Cloudflare and Tailscale steps.
- [Verification retry policy](verifyCompanion/README.md) — Retry failed checks at up to five-second intervals until the ten-minute deadline.
- [New Omni configuration](OmniBootstrap/README.md) — Use server-provided bootstrap state and keep pending edits distinct from generated configuration.
- [YAML download transport](omniDownloads/README.md) — Send the request marker and serialize optional JSON.
- [Backup authorization](OmniBackup/README.md)
- [Omni cluster versions](OmniClusters/README.md)
