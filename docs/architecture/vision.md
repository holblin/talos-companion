# Layer Zero for a Talos home lab

[Project](../../README.md) · [System architecture](README.md) · [Gaps and proposed improvements](priorities.md)

**If every Kubernetes node disappeared tonight, what would you start first tomorrow?**

GitOps gives a home lab a powerful way to rebuild. Once Kubernetes is running and Argo CD can read the repository, it can bring back the workloads described in Git. Getting to that point is the hard part. The cluster may have hosted the DNS server, identity provider, storage gateway or secrets service you normally use to repair it.

Talos Companion exists to make those first steps repeatable for someone who may last have touched the setup a year ago. It helps the owner bring up self-hosted Sidero Labs Omni, sign in and recover the cluster backups Omni needs. The recovery path must work while the target cluster is completely offline.

## Where Layer Zero starts

The layer number depends on what the owner can already rely on. On a spare computer with a container runtime, Companion can be the first service the owner installs. In a home lab where Unraid already provides independent compute and storage, Unraid is Layer Zero and Companion is Layer One. Both arrangements should lead to the same Omni configuration and recovery procedure.

```mermaid
flowchart TD
    A["Independent host with Docker"] --> B["Layer Zero · Companion"]
    U["Layer Zero · Unraid"] --> C["Layer One · Companion"]
    B --> D["Self-hosted Omni outside the target cluster"]
    C --> D
    D --> E["Provision or recover Talos nodes"]
    E --> F["Working Kubernetes API"]
    F --> G["Bootstrap or reconnect Argo CD"]
    H[("Git repository and access credentials")] --> G
    G --> I["Reconcile declared workloads"]
    J[("Application data and secrets")] --> I
```

Arrows show the order in which the owner can recover services. Each step has its own tools and credentials. Companion and Omni can share a host. If they do, losing that host removes both, so the owner needs a recovery copy and a way to open it elsewhere.

**The design rule is simple.** A service needed to rebuild the cluster must be available independently of that cluster, or have a documented way to start without it. Apply the same test to DNS, certificates, login, the backup destination and the password manager holding the recovery passphrase.

## Why these capabilities belong together

- **Sign in after a long absence.** Companion provides Omni with OpenID Connect login, basic account administration and an owner password reset through private server logs. Restoring an account preserves its subject ID. Omni still manages its own roles and access policies.
- **Use storage the household already has.** Omni speaks S3. Companion accepts signed uploads to the `omni` bucket and packages the received data with identity state and uploaded recovery material. The owner can keep an encrypted file on Google Drive, an NFS or SMB share, a mounted directory or offline media. Running a separate S3 service is optional.
- **Make the first Omni installation repeatable.** Prepare configuration before Omni is running, or review an existing configuration without replacing its identity. Guide the owner through HTTPS, the login callback and the backup destination. Confirm each connection from the side that will use it.
- **Make Unraid convenient and optional.** Templates and host helpers can simplify installation for Unraid owners. A Docker host with persistent storage must remain a viable starting point. Only the owner should need host-level privileges for provisioning.

## Two backup schedules, two different jobs

```mermaid
flowchart LR
    K["Kubernetes etcd"] -->|Omni snapshot schedule| O["Omni"]
    O -->|Signed S3 upload| R[("Companion receiver")]
    R --> A["Companion archive schedule"]
    S["Accounts, settings and vault"] --> A
    A --> L[("Local encrypted archive")]
    L -->|Copy or download| X[("Storage that survives host loss")]
    M["Omni database and encryption material"] -->|Owner-managed backup| Y[("Separate recovery copy")]
```

A new Companion archive can contain an old cluster snapshot. For example, if Omni stopped uploading on Monday, a successful Friday archive could still restore only Monday’s cluster state. Check the newest snapshot for each cluster, the newest archive containing it and the copy available away from the host.

An Unraid share on the same machine can help recover from an accidental container deletion. It cannot protect against losing the whole machine. Store at least one encrypted copy elsewhere and keep its passphrase independently accessible. A password reset cannot decrypt an archive.

## Stable access when the network changes

A router replacement can change a DHCP lease. A stable hostname can spare the owner from changing the OIDC issuer, callback configuration and S3 endpoint during recovery. The hostname still needs a working route and a trusted certificate.

| Access choice | Why an owner might choose it | What to verify after a failure |
| --- | --- | --- |
| Tailscale | Private access through a tailnet name across changing LAN addresses | The owner can sign in independently, re-enroll a replacement device and reach the intended hostname from each client |
| Cloudflare Tunnel | A domain and an outbound tunnel can keep the public hostname stable after an address change | The account, DNS and tunnel are recoverable. A tunnel alone does not make a hostname private. Access policies must allow the required OIDC and signed S3 traffic |
| Local HTTPS | Operation on a LAN without a remote access provider | Local DNS and CA trust work when the cluster is down. Update any address tied to the old router |

Several access methods can coexist. Only one issuer is active. Keep the old route until a real Omni login and backup work through the new configuration. Test Talos node connectivity separately, including SideroLink or WireGuard where used. See [access and connectivity checks](../connections.md).

## What a successful recovery looks like

The most useful demonstration starts with the cluster powered off and an empty replacement host. This is the **target recovery exercise**. Today the owner performs several steps manually.

1. Retrieve the encrypted archive, its original passphrase, Omni’s own backup and keys, and access to Git without using the failed cluster.
2. Start Companion on a fresh volume. Restore the archive, verify owner access, re-establish HTTPS and check the issuer. Connector identities and certificates may need to be recreated.
3. Restore the existing Omni installation using its database and encryption material. For a new lab, generate fresh configuration instead. Verify a real Omni login and access to the restored S3 objects.
4. Follow Omni’s cluster recovery procedure or provision a clean Talos cluster as appropriate. Confirm that the nodes connect and the Kubernetes API responds.
5. Restore or bootstrap Argo CD with its repository credentials. Confirm a known workload reconciles, restore application data and secrets from their own backups, and verify the application works.
6. Trigger a new backup from Omni. Confirm it arrives, export a new Companion archive and retrieve the independent copy.

Companion does not automatically back up Omni’s database, collect its encryption keys, apply etcd snapshots, install Argo CD or restore persistent volumes. Git can reproduce declared configuration. It cannot reconstruct data that was never saved.

Start with [home setup](../home-setup.md), [Omni recovery responsibilities](../omni.md#a-complete-disaster-recovery-plan) and the [archive inventory](server/storage/storage.md).

## About the name

**Talos Companion** is the current name. **Omni Companion** would describe the immediate integration more directly. The naming question remains open. The product goal is to help a home lab recover from the first independent service through the return of GitOps.
