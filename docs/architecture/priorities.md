# Layer Zero recovery checks

[Vision](vision.md) · [System contracts](README.md) · [Change guide](changes.md)

The five recovery workflows are implemented. Use the exercises below to qualify your installation. A local test or an owner confirmation cannot establish that a different home network, storage provider or Omni release works.

```mermaid
flowchart TD
    Docker[Docker Compose] --> Setup[Create or restore Companion]
    Unraid[Unraid template] --> Setup
    Setup --> Plan[Keep a recovery checklist offline]
    Setup --> Access[Verify stable HTTPS]
    Access --> Config[Generate or review Omni configuration]
    Config --> Browser[Owner confirms login]
    Config --> Receiver[Observe signed snapshot for expected cluster]
    Receiver --> Export[Export encrypted copy]
    Export --> Compare[Compare retrieved bytes]
    Plan --> Drill[Rehearse independent restore]
    Compare --> Drill
    Repair[Router or provider changed] --> Access
```

## 1. Show what can actually be recovered

Open **Overview** for warnings and **Backups → Snapshot freshness and copies** for details. Set the maximum snapshot age from 1 to 8760 hours. The default is 48 hours. Compare the object date with the signed receipt and the contents of the latest completed copy per destination. Download the local file from backup history. To test a retrieved copy, select it under the corresponding comparison control. Matching encrypted bytes alone cannot prove physical independence or successful decryption.

[Evidence journal and API](server/storage/evidence/README.md) · [Recovery workspace](client/backups/RecoveryEvidence/README.md) · [Scheduled failure and retry test](../../delivery/verification/http/evidence.mjs)

**Acceptance exercise.** Stop uploads for one of two clusters, then disconnect the backup share. Run the schedule and restart Companion. The owner can identify the stale cluster, download the new local archive and see the failed external copy with the time of the last success. A successful retry clears only the problem it resolved.

## 2. Give the owner a recovery plan that survives the host

Use **Print recovery checklist** or download the text file on the Ready screen or in **Backups**. Complete the storage, version, network and access references offline. Record shared hardware and untested dependencies. Keep the passphrase and actual credentials separately. Regenerate the sheet after changing hosts, issuer or storage.

[Offline worksheet contract](client/setup/RecoveryPlan/README.md) · [Archive inventory](server/storage/storage.md)

**Acceptance exercise.** Give the owner the checklist and an empty host. With the old host and cluster offline, they can retrieve the archive independently, restore Companion, recover Omni and reach the Kubernetes API. Record the elapsed time, newest recovered snapshot and every undocumented dependency. Run the drill on an isolated network to avoid conflicting with the live installation.

## 3. Verify the complete Omni setup

Open **Omni configuration → Omni recovery checks**. Generate a new configuration or review and export or apply an existing one. Check HTTP reachability, then sign in to Omni yourself. Apply the S3 resource, specify the cluster UUID to watch and initiate an Omni snapshot. Confirm independent retrieval and rehearsal only after completing them. A new configuration starts a new review.

[Milestone contract](client/access/OmniMilestones/README.md) · [Omni procedure](../omni.md)

**Acceptance exercise.** Allow Companion to reach its own receiver while blocking Omni’s route to it. The UI must leave the upload milestone incomplete. Restore connectivity, initiate a real backup in Omni and verify that the expected cluster’s new snapshot appears.

## 4. Rehearse a router or provider change

Open **Companion access → Public URLs → Network repair and rehearsal**. Recover the same hostname when possible. Recheck the issuer and separately confirm the browser, login, upload and node paths. Keep an offline copy of the repair instructions. These rehearsal checks reset when leaving the page or changing the issuer.

[Repair workflow](client/access/NetworkRepair/README.md) · [Local access and rollback](../connections.md)

**Acceptance exercise.** Change the LAN subnet, then repeat with the remote access provider unavailable. With the cluster offline, the owner can regain local access without changing the issuer accidentally. When migration really is necessary, the owner can verify the replacement path before removing the previous one.

## 5. Give both starting points equal coverage

Use the [two installation paths](../../README.md#install-companion) and shared first-run checklist. Use private startup logs or the generated setup-token file unless an override was provided. Release checks compare the source version, requested tag, documentation, image examples, helper and generated Unraid bundle before publication.

[Release contract](delivery/operations/release/README.md) · [Deployment checks](../../delivery/verification/http/docker-interface.mjs)

**Acceptance exercise.** Start from a clean Linux Docker host and a clean Unraid installation. Complete setup, login, backup and isolated restore on each. The Docker path must require neither Unraid directories nor an Unraid account.

## How to review future changes

For every new dependency, answer these questions in the affected module specification.

- Can the owner reach it while the cluster is off and the router has changed?
- If the host is lost, what survives, where is it stored and what opens it?
- Which result did Companion observe directly, and which still needs an owner check?
- Can a household that uses only local HTTPS and ordinary Docker still recover?
