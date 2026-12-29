[Architecture](../../../README.md) / [Parent subsystem](../README.md)

# Recovery evidence

## Contract

An administrator can inspect the evidence available on this installation. Each observed success describes a specific operation at a particular time. No status asserts that a remote object still exists, that a snapshot can be decrypted or that a whole cluster can be restored.

```mermaid
flowchart TD
    S[Signed S3 write] --> V{Successful completed snapshot?}
    V -->|Yes| R[Record cluster and receipt time]
    V -->|No| N[No milestone]
    I --> Objects[Snapshot keys, sizes and archive matches]
    I[Receiver inventory] --> A[Encrypt retained snapshot set]
    A --> L[Record committed name, digest and snapshot dates]
    L --> T{External transfer}
    T -->|Failed| F[Keep previous success and record warning]
    T -->|Completed| C[Replace destination evidence]
    C --> H{Retrieved file matches SHA-256?}
    H -->|Yes| B[Record readback time]
    H -->|No| D[Reject comparison]
    R --> E[(Installation evidence)]
    L --> E
    F --> E
    C --> E
    B --> E
```

### Storage and lifetime

`DATA_DIR/recovery-evidence.json` is a local journal of latest outcomes. A process mutex serializes updates under the existing single-instance constraint. Each replacement uses a synced temporary file. The file is excluded from archives. On a fresh restore, the receiver inventory can establish snapshot dates, while observations from the old installation remain unknown. A missing journal starts with an age limit of 48 hours. Invalid JSON fails the report. A failed journal write must not invalidate the committed archive.

- The [receiver](../receiver/README.md) records receipt time after a successful signed object PUT or multipart completion for a nonempty regular snapshot at a recognized cluster UUID and reverse timestamp key. A signature identifies a credential holder. It cannot prove the uploading program or validate the snapshot payload.
- The [archive job](../backup/README.md) records the newest included snapshot time per cluster for the last completed file per destination. Report the time encoded in the object name separately from upload, archive and transfer times. A zero retention limit keeps all snapshots.
- A failed transfer retains the target’s last success and readback. A successful publication with failed pruning records the copy and warning. A replacement resets its readback. Destination fingerprints distinguish configured folders and shares without storing their credentials. Replacing a mount at the same path is invisible to Companion.
- A new configuration generation, reviewed export or managed apply starts a fresh Omni review. Changes to the issuer or registered callback invalidate it. Reachability is observed from Companion. Sign-in, retrieval without the original host and a restore drill require explicit owner confirmation.

### HTTP surface

- `GET /api/recovery/evidence`
- `POST /api/recovery/evidence`
- `POST /api/recovery/readback`

All reads require an administrator. Both writes also check the CSRF marker and origin. GET returns server time, current snapshot times, local file presence, outcomes and the current review. POST accepts one tagged action. Set `threshold` with integer `hours` from 1 to 8760. Other actions require the current review `id`. Use `check` to probe the registered Omni origin, `expect` with a cluster UUID, or `confirm` with step `login`, `retrieved` or `rehearsal` and boolean `done`.

Readback streams a multipart file under the destination key. Compare its length and SHA-256 against the recorded encrypted file and recheck the filename at commit. Reject mismatches without staging plaintext or replacing a previous successful observation.

## Implementation

- Implementation [server/storage/evidence/mod.rs](../../../../../server/storage/evidence/mod.rs)

## Acceptance scenario

Run the [two-cluster restart exercise](../../../../../delivery/verification/http/evidence.mjs) and [Omni registration checks](../../../../../delivery/verification/http/omni-bootstrap.mjs). A scheduled transfer failure must survive restart. Recovering the destination clears its warning while preserving old snapshot dates. A bucket probe, rejected upload or prior review cannot establish receipt for the current review.

The review records the saved HTTPS Omni API origin for existing installations, falling back to the public callback origin. It binds the [S3 update](../../integration/omni_backup/README.md) to this target. On success record the acceptance time and clear previous review uploads so only a subsequent snapshot can satisfy the receipt check. Older reviews without an API origin require a fresh export for automatic setup.

## Snapshot inventory

The admin evidence GET returns inventory rows with cluster UUID, filename, UNIX time, bytes and matching destinations. The CSRF-protected name action sets or clears a local display label for an existing cluster directory. Names are limited to 128 UTF-8 bytes and exclude control characters. The backup writer records retained object keys with size and modification time. The report compares these metadata fields without streaming snapshot bodies. This identifies ordinary replacements but is not a cryptographic integrity check. Pre-inventory archives have unknown membership. Restore clears installation-local observations.

## Coordinated backups

For newly created archives, local history records the keys retained, host capture flag and last successful transfer destination at creation. Drop missing local files from the displayed history. Remote completion is historical. Signed uploads generate a unique receipt with key and metadata to reject stale observations during orchestration.
