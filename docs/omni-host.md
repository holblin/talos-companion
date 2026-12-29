# Optional Omni host helper

Use this on a standalone Linux Docker host during a maintenance window. Companion stays available while Omni restarts. Manual downloads continue to work without this helper. The native helper requires a matching build of Companion from this branch. It is available from 0.3.30.

```mermaid
sequenceDiagram
    actor Owner
    participant C as Companion
    participant H as Linux host helper
    participant O as Omni
    Owner->>C: Upload current YAML, review and approve downtime
    C->>H: Private request with source digest and candidate
    H->>H: Check container, mounts, origins, digest and allowed fields
    H->>H: Preserve original and atomically install candidate
    H->>O: Restart pinned container
    C->>O: Check trusted HTTPS response
    alt Acknowledged and running
        H->>C: Confirm completion
        Owner->>O: Verify login and configure Backup Storage
    else Restart or health check failed
        H->>H: Check for drift before restoring original
        H->>O: Attempt restart after restore
    end
```

## Prepare independent recovery

Keep a working host console, a private copy of the original YAML, the previous OIDC callback and S3 settings, and an alternative way to recover access. Confirm the Companion administrator has the expected Omni email. Exclude other writers, container updates and mount changes throughout. The helper has root access and trusts Companion to request downtime. Use a dedicated local filesystem with Unix permissions, locking and atomic rename. Keep all paths off public shares. Other processes running as UID 99 could impersonate Companion.

Build from reviewed sources on a trusted Linux amd64 Docker machine. Use the matching image for Companion. Extract the binary from a disposable container, then transfer it securely to the host if necessary.

```sh
docker build -t companion-reviewed:local .
scratch=$(docker create companion-reviewed:local)
docker cp "$scratch:/talos-companion" ./companion-host
docker rm -v "$scratch"
```

As root on the Docker host, install the executable in a trusted location and create a fresh exchange. On Unraid, use a real private pool path and verify permissions after installation. The executable may need reinstalling after reboot.

```sh
install -o root -g root -m 0700 ./companion-host /usr/local/sbin/companion-host
install -d -o root -g 100 -m 1770 /mnt/cache/omni-capture
```

Add only the exchange as a read/write bind at `/omni-capture` to Companion (UID 99, GID 100). Keep the Docker socket and Omni files out of Companion. The exchange can contain secrets and plaintext archives. Run only one helper, including the [Python alternative](../delivery/operations/omni-capture/README.md).

## Start only the capabilities you need

Require a running Omni container with only `--config-path=/config/omni.yaml`. Specify every bind by its container destination. Add `--data`, `--certs`, `--keys` or `--managed` with the corresponding absolute host directories for separate mounts. Paths must be canonical and disjoint. For apply, verify that Omni can read the file as its owner, set it to mode 0600 and keep the parent writable only by its owner. Avoid links. Verify that /usr/bin/docker and /usr/bin/timeout exist.

For reviewed apply only, substitute the exact existing HTTPS origins, container name and host paths. Run in a stable foreground terminal.

```sh
/usr/local/sbin/companion-host omni-host --allow-restart \
  --container Omni --config /mnt/user/appdata/omni \
  --exchange /mnt/cache/omni-capture \
  --apply-issuer https://companion.example.org --api https://omni.example.org
```

Replace the last line with `--capture` for cold capture only, or append it to enable both. Capture stops Omni while copying its files, attempts to start it again and checks container state. Verify API readiness separately. A cluster snapshot through the Omni API does not require a cold capture.

1. In [Omni configuration](omni.md), upload the exact current file. Pass all three network checks and review the YAML. Apply switches to Companion OIDC, disables Auth0, SAML and WebAuthn, enables S3 and removes the local backup path. YAML formatting and comments can change. Address migrations require manual review.
2. Confirm the restart. Leave Companion and the helper running. The helper waits up to 90 seconds for Companion to acknowledge HTTPS after restart. HTTPS success includes redirects and does not prove login.
3. Test a fresh Omni login. Set the destination in Omni **Backup Storage** or use the separately authorized API flow. Trigger a cluster snapshot and check for a new receipt in Companion. Keep rollback credentials until both tests pass.

## Failure and rollback

Never interrupt an active operation. A timeout, crash or failed confirmation leaves the result uncertain. Check host logs, container state, the active YAML and callback before retrying. The helper attempts automatic rollback on restart or health failure if the installed file is unchanged. It cannot recover from a host crash on its own.

When idle, stop the helper. If manual rollback is necessary, stop Omni, preserve the failed file privately, verify the job ID from the host log and restore the matching `.native/<job-id>.yaml` from the exchange with the original owner and private permissions. Restore the previous Companion callback if changed, start Omni, verify HTTPS and login, and restore the previous S3 settings if needed. Inspect stale requests before clearing them. Protect and retire private rollback copies manually. Remove the exchange mount when discontinuing the feature.

See the [host agent](architecture/server/integration/host_agent/README.md) and [web bridge](architecture/server/integration/host_bridge/README.md) specifications.
