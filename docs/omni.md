# Connect Talos Omni

For builds with the optional [Linux host helper](omni-host.md), an operator can enable reviewed restarts or cold captures. The native helper requires version 0.3.30 or later.

## Guided update of an existing installation

1. Open **Omni configuration**. The progress chart resumes your current review. Choose **Connect an existing Omni instance** to start over. Verify the access method and Omni HTTPS address. Enter the HTTPS address Omni already advertises, including any custom port. Cloudflare or Tailscale can serve Companion while Omni stays on your LAN.
2. Upload the current primary YAML for an automatic preview. On Unraid the usual path is `/mnt/user/appdata/omni/omni.yaml`. Confirm the administrator email, save the previous callback and S3 configuration, and keep the original YAML private. A preview without an import only proposes an overlay.
3. Review sign-in, API URL and backup settings. **Download reviewed omni.yaml** saves the verified network and registers the callback immediately. The replacement keeps `services.api.advertisedURL` as written, updates OIDC, enables S3 and removes `etcdBackup.localPath`. It preserves storage, account UUID, initial users and other service addresses. If the addresses differ, choose **Keep and check** to verify the address in the file. Only choose **Preview migration** to deliberately replace the advertised URL after preparing DNS, TLS and clients. If the field is absent, Companion uses the checked address for the callback without adding a field. Review formatting and any overrides.
4. Stop only Omni. Rename the original to a unique backup name and install the new file in its place with private permissions readable by Omni. Start Omni. Test login in a private window and confirm it under **Omni recovery checks**. Companion automatically checks reachability if needed and retries up to twelve times. If login fails, restore the old file and callback and restart Omni.
5. Select **Open Backup Storage in Omni**. Use your existing Omni login with permission to manage backup storage. Keep any previous settings for rollback. Copy the Endpoint, Bucket, Region, Access Key ID and Secret Access Key from Companion. Leave Session Token empty and choose **Save**. If the destination and credentials already match, proceed directly to verification.
6. Enable backups for the cluster and trigger a fresh snapshot. Track the cluster UUID and leave the checks open. Companion refreshes the receipt automatically. Rolling back YAML cannot revert a separate S3 update. Restore the saved S3 resource separately if required.

### Why the destination is separate

[Omni v1.13.2 configuration](https://github.com/siderolabs/omni/blob/v1.13.2/internal/pkg/config/schema.json) enables S3 storage in `omni.yaml`. The [Backup Storage page](https://github.com/siderolabs/omni/blob/v1.13.2/frontend/src/pages/%28authenticated%29/settings/backups.vue) saves the destination and credentials separately. These settings cover cluster etcd snapshots. Back up Omni’s own database separately.

**Advanced** offers an alternative for owners who want Companion to apply the resource. Create a temporary Admin service account in Omni or run `omnictl serviceaccount create companion-backup -r Admin -t 1h` from an authenticated workstation. Check the API address and receiver. Paste only the key value, approve and select **Apply backup settings**. Remove the temporary account afterward. Inspect Omni before retrying an uncertain result.

## Connect an existing Omni with self-signed HTTPS

Open **Omni configuration**. The progress chart resumes your current review. Choose **Connect an existing Omni instance** to start over. Choose verified Companion access, then enter the HTTPS address you use for Omni, including any custom port. Use a hostname or IP listed in the certificate.

- For a self-signed server certificate, pause after entering the address. Companion automatically fetches a preview. Compare the displayed SHA-256 fingerprint with the one on the Omni host. For example, run `openssl x509 -in /config/tls/fullchain.pem -noout -fingerprint -sha256` using the actual server certificate path. Choose **Use certificate and continue** only after an independent match.
- For a private CA, the automatic lookup selects the root if Omni presents it and it validates the server certificate. Compare the fingerprint with the **root CA file** on the trusted host using `openssl x509 -in root-ca.crt -noout -fingerprint -sha256`. A root also grants trust to other certificates it signs. If the server omits the root, choose **Select public certificate** and supply the public root in PEM format (`.pem`, `.crt` or `.cer`). You can also paste one public PEM certificate. Never include the private key.

For a supplied PEM or publicly trusted HTTPS, select **Continue** to verify and save. An expired certificate or a hostname mismatch still requires a corrected certificate or address. Fetching alone saves nothing. The saved certificate affects Companion’s endpoint checks and connectors. Browser trust and Omni’s trust of Companion are separate.

## Bootstrap a new instance offline

Use **Omni configuration → Set up a new Omni instance** before Omni's first start.
Only Companion needs to be configured with its stable HTTPS issuer. Enter planned Omni
addresses, the initial administrator email, WireGuard IP, ports, TLS/key paths under
read-only `/config` and database paths under writable `/data`. Generate and download
`omni.yaml` without contacting Omni. Companion registers the matching OIDC callback,
uses its actual client credentials, and persists one account UUID across edits/downloads.

Downloads are administrator-only and contain the OIDC client secret. Keep them private.
Prepare certificates and `omni.asc`, explicitly accept Omni's EULA yourself if you agree,
and mount/start the supported image. See the [Unraid installation guide](../deploy/unraid/omni-install.md)
for preparation and mount details. Generated configuration has no active EULA acceptance.

**Configuration generated** and **Omni connected** are separate states. Run connection
validation after startup; the check establishes HTTPS reachability from Companion only.
Verify real sign-in, node connections and backups separately. Enabling S3 mode in the YAML
still requires applying Omni's backup destination resource after startup, as described below.

For an existing installation, choose **Connect an existing Omni instance**, import the
primary YAML and review changes before downloading the updated full file. The scoped
update preserves its account UUID, encryption references, storage paths, initial users and
unrelated settings. Keep the original and inspect CLI/later-file overrides before applying.


## OIDC login

1. Configure and verify a stable HTTPS URL in Companion access, reachable from Omni and your browser, then select it as the active public URL. Put your existing reverse proxy in front of web port 8080 and preserve the Host header. The issuer is saved in app state, never inferred from forwarded request headers.
2. In Companion → Identity, register Omni’s **exact** OIDC callback URL. Current Omni implementations commonly use `https://omni.example.com/oidc/consume`; verify your Omni version’s configuration. Redirect matching is exact.
3. Use the issuer, client ID, and client secret shown in Companion. An Omni configuration excerpt:

   ```yaml
   auth:
     oidc:
       enabled: true
       providerURL: https://companion.example.com
       clientID: omni
       clientSecret: REPLACE_WITH_COMPANION_CLIENT_SECRET
       scopes:
         - openid
         - email
         - profile
   ```

   The equivalent flags are `--auth-oidc-enabled`, `--auth-oidc-provider-url`, `--auth-oidc-client-id`, `--auth-oidc-client-secret`, and `--auth-oidc-scopes`. Check your Omni release for exact CLI syntax. Recent Omni versions also accept `OMNI_AUTH_OIDC_CLIENT_SECRET`.

4. Add accounts in Companion. Configure the appropriate users, initial administrators, roles, and access policies **in Omni**. A Companion administrator is not automatically an Omni administrator.

Companion supports a single confidential OIDC client with authorization-code grants, optional S256 PKCE, 60-second single-use authorization codes, and five-minute tokens. It does not implement refresh tokens, device authorization, dynamic client registration, or federated logout. Companion account emails are trusted assertions by your local administrator; there is no email verification service.

## Receive cluster backups

Enable S3 etcd backups when starting Omni. The current Omni configuration has `etcdBackup.s3Enabled: true` (CLI: `--etcd-backup-s3`). Local and S3 modes are mutually exclusive.

After Companion’s initial account setup, its authenticated S3 receiver is available on the same port as the web UI (8080 by default), with bucket `omni`. Use the Companion origin as the S3 endpoint without adding a path. It supports path-style S3 requests with AWS signatures. Apply this resource through `omnictl`, replacing endpoint and credentials with the values from Companion → Identity:

```yaml
metadata:
  namespace: default
  type: EtcdBackupS3Configs.omni.sidero.dev
  id: etcd-backup-s3-conf
spec:
  bucket: omni
  region: us-east-1
  endpoint: https://talos-companion.example.com
  accesskeyid: REPLACE_WITH_ACCESS_KEY
  secretaccesskey: REPLACE_WITH_SECRET_KEY
  sessiontoken: ""
```

```sh
omnictl apply -f etcd-backup-s3-conf.yaml
omnictl get etcdbackupoverallstatus
```

Omni validates the target by listing its bucket. Companion 0.3.27 handles Cloudflare’s [Accept-Encoding rewrite](https://developers.cloudflare.com/fundamentals/reference/http-headers/#accept-encoding) on requests signed by Omni. If you saw `SignatureDoesNotMatch` through Cloudflare, retry Save after upgrading Companion. If it persists, confirm the endpoint has no bucket path, copy both keys again, clear Session Token and check that proxies preserve the host, path and query. The generated resource always uses the selected Companion origin, including its port. Existing S3 aliases are ignored during setup. Reapply the resource to change a previously configured Omni installation. Use trusted HTTPS across untrusted networks. Ensure any proxy supports large streaming uploads and preserves signed request headers, paths and query parameters.

Use Omni’s UI or an `EtcdManualBackups.omni.sidero.dev` resource to trigger a cluster backup, and configure per-cluster automatic backups in Omni. Companion’s own schedule exports recovery bundles of data it has already received; it does not trigger Omni snapshots.

## A complete disaster-recovery plan

There are three different recovery concerns:

1. **Companion identity:** local accounts, Argon2 password hashes, RSA signing key, OIDC client secret, Google tokens, and receiver credentials. These are included in every Companion recovery file.
2. **Omni-managed cluster etcd:** objects written by Omni to the S3 receiver. These objects and the receiver’s filesystem metadata are included in recovery files. Restore the Companion file first, reconfigure Omni to use the restored S3 endpoint if its address changed, then follow Omni’s cluster-etcd recovery procedure. Companion does not directly apply etcd snapshots to Talos machines.
3. **Omni’s own database and encryption material:** back up the Omni database and its GPG/KMS configuration using the official Omni procedure. Receiving a Kubernetes etcd backup does not back up Omni’s own database. Upload your Omni encryption keys, configuration, or relevant external secrets through Companion → Backups → Omni credentials and recovery material (16 MiB per file). They are included in subsequent encrypted recovery files and downloadable by administrators after restore. Preserve a separate offline copy as well.

Restoring Companion can replace the first administrator’s credentials without changing their subject ID, so existing Omni identity mapping can remain valid. If you change their email, check Omni’s user mappings/ACLs. If you change Companion’s public origin, update Omni’s provider URL as well.

## Official references

- [Omni OIDC configuration schema](https://github.com/siderolabs/omni/blob/main/internal/pkg/config/schema.json)
- [Create etcd backups](https://docs.siderolabs.com/omni/cluster-management/etcd-backups)
- [Omni self-hosting and database recovery](https://docs.siderolabs.com/omni/overview/what-is-omni)
- [S3 implementation used by Companion](https://github.com/Nugine/s3s)

These interfaces were checked on November 1, 2026. End-to-end testing against your actual Omni release remains necessary.

## Find an uploaded snapshot

Open **Backups → Backup history** and expand an Omni snapshot. Match the UUID on Omni's Control Plane Backups page and use **Add cluster name** once for a friendly label. The path starts at the container data directory. With the default Unraid mapping, replace `/data` with `/mnt/user/appdata/talos-companion`.

**Backup history** lists encrypted Companion recovery files alongside snapshots, newest first. Choose **Back up now** to package retained snapshots. Expand a snapshot to check for the new archive name. Use **Download** beside a recovery archive to save it. Keep a separate off-host copy and rehearse recovery.

## Run one coordinated backup

1. In **Backups → Backup settings**, choose an interval and a destination. Every successful run writes an encrypted local archive and can also copy it to one configured destination. Enable calendar retention to keep the latest archive from each of the seven most recent populated UTC days, four ISO weeks and twelve months. Periods overlap. Count retention remains available. Keep the passphrase and an off-host copy separately.
2. Under **Choose what to back up**, enable fresh snapshots. Confirm that the displayed HTTPS endpoint is the intended Omni instance. Create a dedicated service account in Omni with access to every intended cluster. It needs read/list on clusters and cluster UUIDs and read/create/update on manual etcd backup requests. Verify the permissions on your Omni version. Hidden clusters cannot be discovered. Paste the service account key once. It must remain valid when the schedule runs. Rotate before expiry. This is independent of the temporary account used to configure S3.
3. Optionally follow the [host capture guide](../delivery/operations/omni-capture/README.md) for an embedded single-host Omni deployment. Confirm the captured directories include your actual database, configuration, certificates and encryption key files. Protect the private staging disk. External databases, KMS, independent stores and application volumes need separate protection.
4. Select **Back up now**. A successful cluster run requires a new signed snapshot for every discovered UUID. The optional host capture starts only after those uploads finish. It temporarily stops Omni, including its management API. Companion remains online. A failed capture or incomplete set stops the run before creating a new archive. Review Omni and retry once the cause is clear. Failed remote delivery leaves a local archive and a warning.
5. Expand the new archive in **Backup history**. Compare its contents with the expected cluster list and check the transfer result. Download a copy, verify the encrypted bytes in **Snapshot freshness and copies**, and rehearse restoration on an isolated installation. After restoring Companion, download the private `omni-host-<uuid>.tar` from **Omni credentials and recovery material** and follow the helper's offline restore instructions. Never extract it over a running service. Reauthorize automation on the new installation.

The manual action and timer use the same plan. Existing installations default to archiving received snapshots without calling Omni. Enabling fresh requests does not disable Omni's own periodic backups. Avoid overlapping schedules. Scheduling a capture assumes a running host helper and independent host access.

## Cluster versions on the admin overview

After configuring Omni sign-in, give Companion read access to the same Omni instance. Sign-in alone does not grant API access.

1. In Omni, create a dedicated **Reader** service account for inventory. An authenticated terminal can use `omnictl serviceaccount create companion-inventory -r Reader -t 720h`.
2. On Companion's overview, check the displayed Omni HTTPS address, paste only the key and select **Connect Reader**. The server verifies cluster access before encrypting the key in local appdata. No container change is needed. Use **Replace Reader key** before expiry. **Forget Reader key** removes the local copy. Revoke unused keys in Omni as well.
3. Reconnect after changing the Omni address or restoring onto a new host. Keep the backup passphrase available. The endpoint must support gRPC and trusted TLS. The optional legacy pair `OMNI_READER_ENDPOINT` and `OMNI_READER_KEY` overrides app settings. Never reuse a backup Admin key.

Companion issues OIDC tokens for interactive login. Omni grants API privileges to registered signing keys and enforces roles. A successful test confirms read access and cannot rule out extra privileges. Choose Reader explicitly.

Each row shows the last successful Talos OS and Kubernetes versions reported by Omni. A version marked **configured** is the cluster target when successful upgrade history is unavailable. During a rollout, individual nodes may differ. Companion shows the highest newer version in each completed Omni upgrade status. **Up to date** means Omni offers no newer version for that cluster. Missing status is shown as unknown. This view cannot start upgrades.

## One account for inventory and backup requests

In **Overview → Omni clusters**, choose auto-renewing Admin access only if you trust Companion with full Omni administration. Omni requires Admin permission for key renewal. In **Omni → Settings → Service Accounts** create a dedicated Admin named **companion-automation** with a single 365-day key. Paste only the key and select **Connect automation**. No Docker variables are needed. Avoid sharing this account with other tools.

To reuse it for backups, open **Backups → Choose what to back up**, select fresh snapshots and save. This also affects scheduled archives. Host capture and Omni restarts remain separate opt-ins.

Companion checks every six hours and renews within 30 days of expiry. It verifies a new key before replacing the encrypted local copy and revoking its predecessor. If renewal is overdue, inspect Omni for extra keys, verify the address and check Companion logs. If the key expired or was lost, recreate the dedicated account and reconnect it. Revoke access in Omni when decommissioning. See [rotation and recovery](architecture/server/integration/omni_account/README.md).
