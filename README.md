# Talos Companion

[Layer Zero vision](docs/architecture/vision.md) · [Architecture and module specifications](docs/architecture/README.md) · [HTTP routes](docs/architecture/server/routes.md) · [Structural change guide](docs/architecture/changes.md)

**How do you rebuild a GitOps home lab when the Kubernetes cluster is gone?** Talos Companion runs outside the cluster. It helps you configure self-hosted Omni, sign in and receive cluster backups on storage you control. From there you can use Omni to recover Talos and Kubernetes, then bring Argo CD back online.

Companion can be the first service you install on an independent Docker host. If Unraid is already Layer Zero in your home lab, Companion can be Layer One. Both paths use the same container. See the [recovery vision](docs/architecture/vision.md) and [recovery checks and exercises](docs/architecture/priorities.md).

![Companion dashboard, using an isolated test account](docs/assets/dashboard.jpg)

## What it does

- First launch: create an administrator or restore an encrypted recovery file.
- Restore: optionally replace the first administrator’s name, email, and password while preserving their OIDC subject ID and all other accounts.
- Identity: a dedicated OIDC provider for Omni, with discovery, RS256/JWKS, authorization codes, S256 PKCE, and userinfo.
- Accounts: administrators can create/remove accounts; members can change their own password and sign in to Omni.
- Receiver: authenticated S3 API, including multipart uploads, backed by the Rust `s3s`/`s3s-fs` libraries. Omni’s bucket is created automatically.
- Recovery: encrypted snapshots include accounts, password hashes, signing keys, client credentials, Google tokens, uploaded Omni recovery material, and all received S3 data and metadata.
- Destinations: persistent local storage, authenticated browser download, Google Drive, and native remote NFSv3/SMB shares. Every remote transfer retains a local copy.
- Scheduling: daily by default, configurable in the administrator UI and persisted configuration file.
- Omni setup and repair: LAN/private-CA, Cloudflare DNS/ACME and Tailscale profiles, scoped configuration previews/overlays, HTTPS reachability checks, and an owner-run provisioning/migration helper. See the [home setup tutorial](docs/home-setup.md).
- Owner recovery: request a single-use, 15-minute code from the sign-in page, read it in private server logs, and choose a new password. No command or restart is needed. Access to logs is recovery authority. See the [recovery guide](docs/home-setup.md#recover-a-forgotten-administrator-password).

This is an initial implementation. The S3 backend uses the upstream experimental filesystem provider. Automated tests exercise signed S3 requests and multipart uploads; validate against your own Omni deployment before depending on it for recovery. Upload Omni encryption keys/configuration through the recovery-material vault to include them in snapshots. For coordinated backups, enable fresh cluster requests in **Backups → Choose what to back up**. The separate [Omni capture helper](delivery/operations/omni-capture/README.md) can also include a stopped single-host Omni database, configuration and local keys. It requires explicit setup and permission for brief downtime on every run. See [Omni setup and recovery](docs/omni.md).

## Install Companion

Use a Linux amd64 host outside the cluster. Choose one path and keep the setup port on a trusted network. The release target for this checkout is `holblin/talos-companion:0.3.31`. Check [Docker Hub tags](https://hub.docker.com/r/holblin/talos-companion/tags) before pulling. If that tag is pending, choose a published version or build this checkout locally.

### Linux with Docker Compose

In a new directory, save [compose.hub.yaml](deploy/compose.hub.yaml) as `compose.yaml`. If the pinned tag is pending, set `TALOS_COMPANION_IMAGE=holblin/talos-companion:latest` in a private `.env` beside it or replace `latest` with a verified tag.

With Docker Engine and the Compose plugin installed, run the following commands.

```sh
mkdir data
sudo chown 99:100 data
sudo chmod 700 data
docker compose up -d
```

For a source build, use the repository root and its own `compose.yaml`, prepare the same data directory and run `docker compose up -d --build`.

Continue to the [first-run checklist](#first-run-checklist). The host token file is `data/setup-token`.

### Unraid

Follow the [Unraid steps](docs/unraid.md#persistent-paths-and-ports) to prepare appdata and import the [public template](https://github.com/holblin/talos-companion-unraid). Check the Repository tag, leave secret overrides blank and start the container. Continue to the [first-run checklist](#first-run-checklist) with the container log or the `setup-token` file in appdata.

### First-run checklist

1. Read the generated token in private first-start logs (`docker logs talos-companion` or the Unraid log viewer) or the host file mounted at `/data/setup-token`. If you set `SETUP_TOKEN`, use your override. Keep logs private.
2. Open `http://HOST:8080` on a trusted LAN or use your HTTPS proxy. Confirm the intended public URL. Enter the token and create an administrator, or restore a `.tcb` with its original passphrase on an empty installation.
3. Review backup settings. Save the installation backup passphrase outside the host and re-enter it at Review. Finish setup and sign in.
4. In Backups, create and download an encrypted recovery file. Keep a copy off the host. On an isolated host with empty storage, repeat your installation path, choose restore with the new setup token and use the archive’s original passphrase. Sign in and verify the recovered data before relying on the copy.

See [Omni setup](docs/home-setup.md), [Google Drive](docs/google-drive.md) and [publishing](docs/publishing.md). Companion’s source, templates and documentation use the [MIT license](LICENSE).

## Development with mise

Run the development commands from the repository root. The [server](server/),
[client](client/) and [delivery tools](delivery/) mirror the folders in the
[architecture handbook](docs/architecture/README.md). For example,
[server/identity/auth](server/identity/auth/) implements the
[account and session specification](docs/architecture/server/identity/auth/README.md).

Install [mise](https://mise.jdx.dev/), then:

```sh
mise trust
mise install
mise run web:install
```

Tool versions live in `mise.toml`; download metadata lives in `mise.lock`. Rust and npm dependencies have their own committed lockfiles. The frontend pins React 19.3.1, Vite 8.3.5, and TypeScript 6.0.3; TypeScript stays within the version range supported by the strict type-aware lint tooling.

Optionally set `SETUP_TOKEN` (24+ characters) and `BACKUP_PASSPHRASE` (16+ characters) in your shell. Otherwise a fresh installation generates private persistent `/data/setup-token` and `/data/backup-passphrase` files with mode `0600`; the setup token appears in the first-start logs. The backup passphrase is shown only in the token-protected setup wizard. An initialized installation never silently replaces missing secret files. `.env` is used by Docker Compose; it is not automatically read by the Rust executable.

```sh
# Terminal 1: backend. Setup detects the browser address.
mise run dev
# Terminal 2: Vite, with API/OIDC proxies to the backend.
mise run web:dev
```

Open `http://localhost:5173`. Native Windows Rust builds require Visual Studio C++ build tools. Docker builds target Linux amd64 with musl, appropriate for Unraid.

```sh
mise run web:build  # TypeScript validation + production frontend
mise run check      # Rust formatting, Clippy, unit tests
mise run test       # Unit tests + full HTTP/S3 recovery integration test
mise run build      # Frontend + release executable
mise run docker:build
```

CI uses mise for the same checks and verifies both layers and the exact connector contents of all four variants. It also checks each scratch container can serve the frontend and run its own health probe.

## Docker image variants

The scratch image combines a connector and certificate layer with a static Rust executable and the compiled React client. Cloudflare Tunnel and the Tailscale daemon are included by default. The Tailscale CLI is not bundled.

| Tag | Included connectors | Local build argument |
| --- | --- | --- |
| `latest` (default) | Cloudflare Tunnel and Tailscale daemon | `CONNECTORS=both` |
| `latest-cloudflare` | Cloudflare Tunnel | `CONNECTORS=cloudflare` |
| `latest-tailscale` | Tailscale daemon | `CONNECTORS=tailscale` |
| `latest-minimal` | None; use local HTTPS or your own reverse proxy | `CONNECTORS=minimal` |

These tags are produced by the release workflow after verification. Version and commit tags
use the same suffixes, for example `<version>-tailscale` and `sha-<commit>-minimal`.
The default `docker build` and Compose configuration include both connectors.

```sh
docker build --build-arg CONNECTORS=tailscale -t talos-companion:tailscale .
# For the registry Compose deployment, once the selected tag is published:
TALOS_COMPANION_IMAGE=holblin/talos-companion:latest-cloudflare docker compose -f deploy/compose.hub.yaml up -d
```

All variants retain the same ports, user, mounts and healthcheck. The app reports which
connectors are included and prevents starting an excluded connector. Tailscale is managed
through its private Unix socket; saved identity and HTTPS routes remain in `/data`.
Changing variants preserves appdata but stops any connector omitted from the new image.

## Frontend

The interface uses React Spectrum S2 for accessible controls, forms, navigation,
file selection, and recovery tables. Responsive layouts use S2's build-time
`style()` macro in `client/components/layout/index.ts`, including explicit native HTML typography
through `documentClass()`. There is no app-owned CSS file. The only CSS import is
Spectrum's standard `page.css`; the macro plugin runs before React in Vite and
emits one shared CSS bundle.

Impeccable is installed locally in `.agents/skills/impeccable` for design audits
and polish. It is available to Codex on the next turn. Run its mechanical check
from the repository root on Windows:

```powershell
.agents/skills/impeccable/scripts/impeccable.cmd detect --json client
```

The installation does not enable automatic agent hooks. See
[the design review](docs/design-review.md) for findings, implemented changes,
verification limits, and the repeatable desktop/mobile video capture workflow.

TanStack Router provides `/`, `/backups`, `/access`, `/omni-configuration`, `/accounts`, and `/settings` (with `/identity` retained as an alias),
including browser history and direct links. Spectrum's Provider delegates app
links to the router. Rust explicitly serves the app with HTTP 200 for these
frontend routes while keeping unknown paths at HTTP 404.
TanStack Query owns setup status, the session, administrator data, Omni settings,
and mutations. Successful writes invalidate affected queries; logout removes
cached administrator data. Setup and Omni configuration are loaded on demand.

`mise run web:check` runs formatting, strict lint/type checks, the production
build, and Vitest DOM integration tests with the real S2 controls. Tests exercise
setup and passphrase confirmation, login, navigation, backup creation, settings
serialization, and logout. They do not replace visual browser checks.

`npm ci` applies narrow declaration-only compatibility fixes for React Aria's
duplicate DOM properties under `exactOptionalPropertyTypes` and the macro
plugin's unused bundler types. See `delivery/build/web-build/patch-dependency-types.mjs` when
upgrading these dependencies. `skipLibCheck` remains disabled.
The server CSP permits React Aria's two fixed runtime style blocks by hash;
frontend tests verify those hashes against the installed dependency.

The Identity screen includes a [guided connection wizard](docs/connections.md).
Cloudflare and Tailscale are included in the normal image: authorize them in the UI,
confirm Omni’s address, and let Companion configure and verify the service routes.
There is no separate connector installation or connection-specific Docker setting.

## Language safety checks

Project-owned Rust code forbids `unsafe` in every target, including tests. Compiler warnings and Clippy's standard lint group are errors. This policy does not ban unsafe implementation details inside the Rust standard library or third-party crates.

The frontend and Vite configuration use TypeScript strict mode, checked indexed access, exact optional properties, dependency declaration checking, and unused/unreachable-code checks. Type-aware ESLint uses `strictTypeChecked` and rejects explicit `any`, unsafe operations, non-null assertions, and TypeScript suppression comments; inline ESLint overrides are disabled. Every frontend build runs these checks. TypeScript is pinned to 6.0.3, the newest stable release supported by the type-aware lint tooling; TypeScript 7 is currently outside its supported range. The lint dependency tree pins minimatch 11.0.1 to avoid the glob amplification advisory.

Run `mise run check` and `mise run web:check` locally; GitHub Actions runs both.

## Configuration

First launch opens a guided installation wizard: choose a fresh installation or recovery, verify the setup token, enter administrator or recovery details, choose an initial backup routine, and review before applying. The final checklist explains Omni integration, external destinations, and the first recovery file. Recovery can replace the first administrator’s credentials while preserving identity and other accounts. Setup-token validation reveals deployment details only to someone holding that token.

Environment variables are startup values supplied by Docker. Only deployment paths, network addresses, and startup secrets use them. Administrators manage retention and scheduled backups in **Settings → Backup settings**, without restarting the container. Defaults are seven recovery files per destination, 30 Omni snapshots per cluster, and a daily local backup. Set a retention count to zero to keep everything; scheduling can be disabled.

The UI atomically saves settings in `/data/config.json`. To edit the file manually, stop the container, edit it, and restart. Invalid configuration prevents startup instead of silently replacing your choices. Supported fields:

```json
{
  "retention": { "recovery_keep_last": 7, "snapshot_keep_last": 30 },
  "schedule": { "enabled": true, "interval_seconds": 86400, "destination": "local" }
}
```

Intervals range from 60 seconds to one year; destinations are `local`, `network`, or `drive` (`mounted` remains supported for legacy configurations). Saving resets the schedule timer. An active backup finishes using the settings it started with. Recovery files include this configuration and restore it with your accounts. Deployment paths and startup secrets still come from the replacement container.

Native NFSv3 and SMB connections are configured in **Backups → Set up NFS / SMB**. Enter the remote server and share details, then check access and save. No host or Docker mount is required. For host-mounted storage, map the folder to `/data/backups` and use **Local storage**.

Scheduled backups always save locally first and can also copy to one mounted directory, NFS/SMB share or Google Drive folder. The interval starts again when settings are saved.

For calendar retention, select **Keep daily, weekly and monthly files** or add `"calendar": {"daily": 7, "weekly": 4, "monthly": 12}` inside `retention`. An empty calendar object uses these defaults. Each destination independently keeps the newest archive from the last configured number of distinct UTC days, ISO weeks (Monday start) and months containing backups. A file can count toward all three limits. Zero disables an individual period. At least one must be enabled. The creation time comes from the generated archive name, so copying a file preserves its period. Calendar pruning skips unrecognized names and protects the new file. Remove `calendar` to resume `recovery_keep_last`. Omni snapshot counts are independent.

Local, mounted and network retention runs after a successful write. Drive retention runs after a successful upload and moves expired application-tagged recovery files in its configured folder to Trash. Remote failures preserve the new local recovery file and appear in the UI/logs. Use dedicated destination directories/folders for this instance.

Public URLs are configured in the setup wizard and Companion access UI. Setup requires the chosen URL to match the browser address. Add and verify HTTPS URLs, check saved addresses, and migrate the active issuer before removing an old address. Update Omni sign-in configuration after migration. Existing `PUBLIC_URL` environment values remain supported for legacy bootstrap access.

| Variable | Default | Purpose |
| --- | --- | --- |
| `SETUP_TOKEN` | generated on fresh installation | Optional override protecting setup and restore. Minimum 24 characters; otherwise persisted privately in `/data/setup-token`. |
| `BACKUP_PASSPHRASE` | generated on fresh installation | Optional override encrypting new backups. Minimum 16 characters; otherwise persisted privately in `/data/backup-passphrase`. Save a separate recovery copy. |
| `DATA_DIR` | `data` (`/data` in Docker) | State, S3 receiver files, and recovery files. |
| `WEB_DIR` | `dist/client` (`/web` in Docker) | Compiled frontend. |
| `LISTEN_ADDR` | `0.0.0.0:8080` | Shared Web/API/OIDC and authenticated S3 listener. S3 becomes available after setup. |
| `MOUNTED_BACKUP_DIR` | unset | Legacy additional local directory; new host mounts should use /data/backups with Local storage. |

## Recovery and limits

The wizard Review step reveals the current backup passphrase so you can copy it or download a plain-text recovery note. Checking the saved box hides it and requires a matching re-entry before creation or restore. Both endpoints validate the confirmation on the server. To reveal it again, uncheck the box. During restore this is the replacement server's passphrase for **future** backups; the uploaded backup still needs its original passphrase.

Optionally download an age-encrypted recovery note using one or more native `age1` public keys or `ssh-ed25519`/`ssh-rsa` public keys. You can import supported public SSH keys from an explicitly selected GitHub username, review them, and download the note. The note contains the backup passphrase; the `.tcb` backup format and passphrase-based restore remain unchanged. Private keys never reach the server. Decrypt the note locally with `age -d -i /path/to/private-key talos-companion-recovery.txt.age`, then use the recovered passphrase to restore the backup. Keep a matching private key long-term, even if it is removed from GitHub. Hardware-backed SSH keys are unsupported. The note and the actual backup must both be retained.

Recovery files use the **version 2** binary envelope (`TCBACKUP` followed by byte `2`) and a standard passphrase-encrypted [age](https://age-encryption.org/v1) stream containing a tar archive. Each file gets independent encryption material. The scrypt work factor is fixed at `log_n=16` (about 64 MiB of KDF memory); restore rejects higher work factors. Payload encryption authenticates bounded 64 KiB chunks. The previous version 1 format is deliberately unsupported: recreate any old recovery files before using this version.

There is **no fixed recovery-file size cap**. Archive creation, encryption, browser downloads, mounted copies, restore uploads, and decryption stream through bounded buffers instead of loading whole archives into RAM. Google Drive reads at most 8 MiB of file data per upload request. Archive content is not compressed, so size is approximately the retained receiver data and credential files plus tar/encryption overhead. Available disk space, filesystem limits, and proxy configuration remain practical limits.

Creation writes an encrypted temporary file in `/data/backups`, completes encryption, syncs the file, and atomically publishes it. Failure does not publish a partial recovery file. Restore spools the encrypted upload to a private temporary file, then decrypts/extracts into a private staging directory. The stream is consumed through its final authentication tag before any state is replaced. Allow space for the encrypted upload **and** extracted data during restore, and configure your reverse proxy to allow large uploads and long-running requests.

Retention runs on backup creation, including scheduled backups. New archives include only the newest configured Omni snapshots per cluster. Expired source snapshots are removed **only after** the new local recovery file is fully committed. Only Omni's recognized `<cluster-UUID>/<16-hex-reverse-timestamp>.snapshot` objects and their exact `s3s-fs` sidecars are pruned; unrelated objects, credential files, and multipart staging files are preserved. The receiver pauses S3 operations while archiving and pruning, so configure Omni/proxy timeouts for large snapshots.

Restore is permitted only on an uninitialized instance. The archive is decrypted and validated incrementally in staging before replacement. Absolute paths, traversal, links, special files, duplicate paths, unsupported versions, malformed identity state, oversized metadata fields, and archives with over one million entries are rejected. Archive byte size is not limited. Sessions and pending authorization codes live only in memory and are never backed up. The replacement installation generates its own setup token and future backup passphrase unless you supply explicit overrides. Public URLs are managed in Companion access after restoring.

Keep `/data` private: active credentials and signing keys are stored there; encrypted export protects the recovery file, not the live data directory. Only trusted administrators should have access to backup/identity APIs. Configure local HTTPS, Tailscale or Cloudflare in **Companion access**, then select a verified method in **Omni configuration**. An existing reverse proxy is also supported. The app has no public registration or email verification service: an administrator adding an account asserts ownership of its email address. Omni roles and ACLs remain managed in Omni. Password changes and removals revoke companion sessions; already issued tokens remain valid until expiry (five minutes), and Omni may retain its own sessions.
