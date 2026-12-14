# Deploy on Unraid

For Linux amd64, check the release target `holblin/talos-companion:0.3.22` against [Docker Hub tags](https://hub.docker.com/r/holblin/talos-companion/tags). Select an already published tag if the target is pending. For other Docker hosts, follow the [Linux instructions](../README.md#linux-with-docker-compose).

The repository includes a build/publish workflow and a template-only bundle generator. Public templates for Companion and Omni are available in [talos-companion-unraid](https://github.com/holblin/talos-companion-unraid). See [publishing instructions](publishing.md) for registry-only Compose installation and Community Apps catalog review, which is separate from public template availability.

## Omni template

Use the separate [Omni installation guide](../deploy/unraid/omni-install.md) and
[Omni template](../deploy/unraid/omni.xml) for a new Omni deployment. It pins the official
Omni v1.13.2 image and uses private file-based configuration. It does not change an
existing Omni container. Omni has separate licensing, EULA, TLS and networking prerequisites.

## Persistent paths and ports

| Container path/port | Unraid mapping |
| --- | --- |
| `/data` | `/mnt/user/appdata/talos-companion` (read/write) |
| `/data/backups` | Optional host-mounted backup directory (read/write), used by Local storage |
| `8080/tcp` | Web/API/OIDC and authenticated S3 receiver, typically behind your HTTPS proxy |

In the Unraid terminal, prepare fresh appdata before starting the container:

```sh
mkdir -p /mnt/user/appdata/talos-companion
chown 99:100 /mnt/user/appdata/talos-companion
chmod 700 /mnt/user/appdata/talos-companion
```

Copy `templates/talos-companion.xml` from the public template repository to `/boot/config/plugins/dockerMan/templates-user/my-talos-companion.xml` on Unraid. The source checkout's `deploy/unraid/talos-companion.xml` is for a local build tagged `talos-companion:local`.

In **Docker → Add Container**, choose **talos-companion**, verify the Repository tag and appdata path, leave the optional secrets blank and apply. Open the container log privately or read `/mnt/user/appdata/talos-companion/setup-token`, then follow the [first-run checklist](../README.md#first-run-checklist).

## Single-port upgrades

Web access and S3 backups share container port `8080`. Set Omni's S3 endpoint to the same origin as Companion (scheme, hostname, and port), keeping bucket `omni` and the existing S3 credentials. Remove the old `9000` port mapping and `S3_PORT`/`S3_LISTEN_ADDR` overrides after upgrading the image. Update any custom S3 reverse proxy to forward to `8080`; do not append `/omni` to the endpoint because the S3 client adds the bucket path.

## Cloudflare hostname changes

Saving a Companion Cloudflare address updates the tunnel and DNS routes, then
verifies HTTPS, this installation's identity, OpenID discovery, and signing keys.
If normal DNS access fails, Companion also checks using Cloudflare's public DNS
over HTTPS service. Certificate and hostname validation remain enabled.

If only that check succeeds, the address is saved as **Cloudflare verified · local
DNS updating**. Local DNS caches may still contain an older wildcard or negative
answer. Use **Check Cloudflare** after the cache refreshes to clear this status.
Omni issuer activation still requires verification through normal DNS. Local HTTPS
and Tailscale do not use the public DNS fallback.

## NFS and SMB

Open **Backups → Set up NFS / SMB** to connect directly to a remote server. Choose SMB and enter the hostname, share name, directory, username, and password, or choose NFSv3 and enter the hostname, export path, directory, and numeric UID/GID. The directory must already exist. NFS exports must allow the container's source IP and connections from unprivileged ports. No Docker mount, privileged mode, or additional container packages are required.

**Check access and save** creates, reads, and removes a temporary file before storing the destination. Credentials are stored privately with the application state and included in encrypted recovery files; the API never returns the SMB password. A blank password preserves the existing password only for the same server, share, and username.

Choose **Remote NFS / SMB** in **Backup settings** for scheduled copies, or **Back up to share** for an immediate backup. Uploads stream to a temporary remote file and are renamed after completion. Remote retention runs only after a successful transfer; failures preserve the local recovery file and report a warning. Use a dedicated remote directory for this instance.

If you prefer managing NFS/SMB mounts on the host, map that folder to **/data/backups** and select **Local storage**. Docker mounts are a local filesystem deployment choice and are not part of the NFS/SMB setup flow. The legacy MOUNTED_BACKUP_DIR destination remains supported for existing configurations.

## First launch and restore

Create an administrator, or choose Restore on the initial screen. To restore, supply the `.tcb` file and the passphrase used when it was created. You can replace the first administrator’s credentials while keeping other accounts and identity keys.

Restore requires an uninitialized data directory. Keep the original data directory intact until recovery has been checked on a fresh instance. Use the replacement installation’s generated token and future backup passphrase unless you set overrides. Review the public URL in Companion access.

## Verify the image layers

```sh
docker image inspect talos-companion:local --format '{{len .RootFS.Layers}}'
# 2
docker history talos-companion:local
```

Two `COPY` instructions create the final filesystem: certificates and selected connectors, followed by the app and frontend. The final image has no base OS layers. The default includes both Cloudflare Tunnel and the Tailscale daemon; `-cloudflare`, `-tailscale`, and `-minimal` tag suffixes select smaller variants after publication. `USER`, ports, volume declarations, environment variables, entrypoint, and healthcheck are image configuration, not extra filesystem layers. The `/data` volume and Docker’s injected `/etc/hosts`, `/etc/hostname`, and resolver files are runtime mounts, not application image contents.

The healthcheck is implemented in the Rust binary, so it requires no shell or curl. The running image is read-only except for `/data` and the explicitly mounted destination.

## Guided Apply for an existing Omni

This optional integration is for a private Unraid host running the official root Omni image as **Omni** with only `--config-path=/config/omni.yaml`, a writable bind from `/mnt/user/appdata/omni`, and a trusted TLS endpoint at `https://127.0.0.1:8443`. It expects **talos-companion** with its own PID namespace, UID 99 and `/mnt/user/appdata/talos-companion` at `/data`. Protect both appdata directories from untrusted writes. Other layouts retain manual downloads.

1. Review the [launcher](../delivery/operations/omni-host/start.sh) before installing it as **Companion Omni Apply** in User Scripts. It runs a separate privileged process. Replace the two origins with exact HTTPS origins without trailing slashes and pin the published image digest for the Companion release. Keep the Docker socket out of Companion.
2. Run once and verify the read-only result. Schedule at array startup after Docker is available or use a custom schedule of `*/5 * * * *` to retry startup. The process holds a lock while running. The schedule never initiates an apply.
3. Sign in over HTTPS with a Companion administrator email in Omni's initialUsers. Under **Omni configuration**, pass the network checks and choose **Review live Omni configuration**. Confirm the public Omni URL reaches the correct server, the server trusts Companion HTTPS, and the listed user can still administer Omni. Keep independent recovery access and save the old callback and S3 resource privately.
4. Create a temporary Admin service account in the current Omni, or use `omnictl serviceaccount create companion-setup -r Admin -t 1h` from an authenticated workstation. Enter only the key value in the masked field. Confirm the switch and choose **Apply and restart Omni** once. Remove the temporary account afterward.
5. Keep Companion open. Test a new Omni login in a private window and verify a real backup arrives. The S3 resource is applied even if no YAML fields differ. YAML formatting and comments may change. The original is saved as a private `omni.before-companion-<uuid>.yaml` beside the primary file.

If the request times out, inspect the running configuration, callback and S3 resource before retrying. For manual rollback, stop Omni, restore the matching private copy as `omni.yaml` with mode 0600, start Omni and restore the previous callback and S3 settings as needed. YAML rollback cannot undo an accepted S3 update. A crash may leave a private temporary resource file in the config directory. Remove it after reconciliation.

To retire or upgrade the helper, disable the schedule, verify the PID in `/run/companion-omni.pid` belongs to the helper, stop it when idle and remove its stale socket from Companion appdata. Replace the pinned digest before relaunching. See the [protocol and failure diagram](architecture/server/integration/omni_host/README.md).
