# How well does Companion support Layer Zero?

[Vision](vision.md) · [Architecture](README.md) · [Change guide](changes.md)

These are proposed changes in recommended order. They are not commitments or claims about shipped features. Start with the gaps that can leave an owner unable to recover even when the dashboard looks healthy.

## 1. Show what can actually be recovered

**Today.** [Recovery readiness](../../client/backups/RecoveryReadiness/index.tsx) derives the newest local file from its name and checks whether an external destination is configured. The [archive job](../../server/storage/backup/mod.rs) can succeed locally and return a transfer or retention warning. The [scheduler](../../server/storage/settings/mod.rs) logs errors and discards the successful result containing those warnings. Neither a recent local archive nor a configured destination proves that a recoverable remote copy exists.

**Proposal.** Show separate timestamps and outcomes for each cluster’s most recent received snapshot, the local archive that included it and the last completed external copy. Persist scheduled warnings across restarts without credentials. Distinguish missing evidence, a failed transfer and a copy actually read back. Let owners define how much data loss is acceptable before showing a stale warning.

**Acceptance exercise.** Stop uploads for one of two clusters, then disconnect the backup share. Run the schedule and restart Companion. The owner can identify the stale cluster, download the new local archive and see the failed external copy with the time of the last success. A successful retry clears only the problem it resolved.

## 2. Give the owner a recovery plan that survives the host

**Today.** [Restore](server/storage/storage.md) requires the original archive passphrase. The archive includes uploaded vault material but excludes connector state and does not automatically collect Omni’s database or keys. A Drive token inside the lost archive cannot help the owner retrieve that archive.

**Proposal.** Offer a printable recovery checklist during setup and after material changes. Record the installation versions, issuer, backup location, network prerequisites and where the owner keeps the separate Omni backup, passphrase and Git credentials. Use references to secrets. Keep passwords, keys, tokens and signed download URLs out of the checklist. Ask whether the destination shares a physical host with Companion.

**Acceptance exercise.** Give the owner the checklist and an empty host. With the old host and cluster offline, they can retrieve the archive independently, restore Companion, recover Omni and reach the Kubernetes API. Record the elapsed time, newest recovered snapshot and every undocumented dependency. Run the drill on an isolated network to avoid conflicting with the live installation.

## 3. Verify the complete Omni setup

**Today.** [Configuration generation](server/integration/omni/README.md) prepares YAML before startup. The owner still has to prepare certificates and keys, start Omni, apply its S3 destination resource and enable backups. [Endpoint checks](server/integration/endpoint_checks/README.md) run from Companion. They cannot establish whether Omni’s own network path or a user’s login works.

**Proposal.** Guide the owner through separate milestones for configuration generated, Omni reachable, real sign-in completed, first snapshot received, independent copy retrieved and restore rehearsed. Label each milestone as observed by Companion or confirmed by the owner. Keep the new installation and existing-instance recovery paths distinct.

**Acceptance exercise.** Allow Companion to reach its own receiver while blocking Omni’s route to it. The UI must leave the upload milestone incomplete. Restore connectivity, initiate a real backup in Omni and verify that the expected cluster’s new snapshot appears.

## 4. Rehearse a router or provider change

**Today.** [Access management](server/access/README.md) supports multiple URLs and an explicit active issuer. A changed DHCP lease, expired enrollment or lost certificate can still disrupt access. Connector credentials are outside the archive.

**Proposal.** Add a network repair checklist that distinguishes a changed IP from a changed issuer. Prefer recovering the same hostname when possible. Show checks for owner browser access, Omni login, signed uploads and node connectivity separately. Keep a documented local recovery option for a provider outage.

**Acceptance exercise.** Change the LAN subnet, then repeat with the remote access provider unavailable. With the cluster offline, the owner can regain local access without changing the issuer accidentally. When migration really is necessary, the owner can verify the replacement path before removing the previous one.

## 5. Give both starting points equal coverage

**Today.** The [Compose deployment](../../deploy/compose.hub.yaml) supports a generic Docker host. The [owner helper](../../delivery/operations/provision/home-setup.sh) assumes Unraid root access and dedicated mount paths. The [setup wizard](../../client/setup/SetupWizard/index.tsx) directs users toward template or environment settings even though a fresh installation can generate a setup token.

**Proposal.** Provide two short installation paths that converge at the same first-run checklist. Lead with the actual setup token source, including private startup logs or the generated token file. Keep Unraid-specific host commands in the Unraid path. Verify the documented image, example and helper versions together when publishing.

**Acceptance exercise.** Start from a clean Linux Docker host and a clean Unraid installation. Complete setup, login, backup and isolated restore on each. The Docker path must require neither Unraid directories nor an Unraid account.

## How to review future changes

For every new dependency, answer these questions in the affected module specification.

- Can the owner reach it while the cluster is off and the router has changed?
- If the host is lost, what survives, where is it stored and what opens it?
- Which result did Companion observe directly, and which still needs an owner check?
- Can a household that uses only local HTTPS and ordinary Docker still recover?

When a proposal ships, update the module contract, diagram and tests. Replace the corresponding gap here with a link to the verified behavior.
