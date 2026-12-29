# Optional offline Omni capture

Run this helper manually on the Linux host of a **single self-hosted Docker Omni**.
It requires root, Python 3.11+, procfs and the local Docker CLI. There is no
installer, User Scripts dependency or Docker access inside Companion. Leave the
helper stopped and the exchange unmounted unless you intend to allow downtime.
Every new accepted request can interrupt the API, tunnels and management access.
Keep independent access to the host.

## Operate

1. Verify the exact container name, image version, bind mounts and encryption key
   locations against your deployment. Reserve space for a full uncompressed copy.
   Use trusted, stable, absolute paths with no symlinks, aliases, nested mounts,
   overlapping trees, hard links or special files. Use a local filesystem with
   Unix permissions, sticky bit, flock and atomic rename. Keep parent directories
   under administrator control. Stop other writers, automatic restarts by external
   supervisors, upgrades and key rotation during the capture window.
2. Create a new dedicated exchange directory. The example assumes Companion
   runs as UID 99 with GID 100. Substitute a private group accessible only to
   Companion if other processes share that group. Anyone with write access as
   UID 99 can repeatedly stop Omni and obtain **all database and key material**.
   Do not expose this directory over a network share. Bind only this exchange
   into Companion read/write at /omni-capture. Never mount the Docker socket.
3. From this directory, as root, for the Unraid template layout run

   ```sh
   install -d -o root -g 100 -m 1770 /mnt/cache/omni-capture
   # Companion bind mount: /mnt/cache/omni-capture:/omni-capture:rw
   python3 -I capture.py --confirm-downtime --container omni-siderolabs \
     --exchange /mnt/cache/omni-capture \
     --config /mnt/user/appdata/omni-siderolabs/config \
     --data /mnt/user/appdata/omni-siderolabs/data
   ```

   The paths must match the inspected Docker bind sources for /config and /data.
   Include --keys, --certs and --managed with the corresponding host directories
   when using those separate mounts. Otherwise keep keys and certificates within
   the captured trees. Check for any other required files, external databases,
   KMS credentials, environment settings and container definitions separately.
   These are outside the helper's coverage. This is not a Kubernetes workload
   backup or a distributed etcd snapshot.
4. Request a capture in Companion. Keep the helper in the foreground and watch
   stderr. Ctrl+C or SIGTERM allows the active operation to finish. The helper
   pins the inspected running container ID, allows 60 seconds for shutdown,
   accepts exit 0 or 143, and attempts restart even after stop or archive errors.
   Publication requires Docker reporting running. Independently verify API
   readiness, connectivity and backup integrity. On restart failure, host crash
   or forced helper termination, inspect Omni immediately and restore service
   manually if necessary. A client timeout does not cancel a stop in progress.
   Protect the resulting archive with encryption and restricted retention.

## Exchange protocol

One consumer at a time creates a regular file named **request** as UID 99,
containing a new lowercase hyphenated UUID, optionally followed by one LF.
Publish atomically with a current mtime. The helper polls each second and
accepts requests up to 120 seconds old. It ignores malformed requests and
remembers consumed IDs in the root-only .state directory across launches.
Keep that directory intact. The sticky exchange protects it from replacement.

On success the helper atomically publishes **&lt;uuid&gt;.tar** (plain TAR, UID 99,
mode 0600) with config/ and data/ plus any optional trees at the archive root.
On failure it attempts to publish an empty **&lt;uuid&gt;.failed**. Use a bounded
wait in case of host or storage failure. The consumer removes its request and
response, including on timeout. A withdrawn request suppresses late success.
The helper sweeps abandoned staging files and responses older than one hour.
If a consumer crashes, confirm no operation is active before removing its
abandoned request. Always use a new UUID for retries.

## Offline restore

1. Disable requests and exit the helper. Verify archive provenance, checksum
   and contents before extraction. Reject absolute paths, traversal, links,
   devices and unexpected roots. Preserve a separate rollback copy of the
   current directories and Docker configuration while Omni is stopped.
2. On an isolated host with Omni stopped, extract the trusted TAR as root into
   a new empty private directory with GNU tar --numeric-owner -xpf ARCHIVE -C DIR.
   Check permissions, keys, certificates, configuration paths, SQLite sidecars
   and the entire embedded etcd tree. ACLs and extended attributes are not saved.
3. Map each complete restored tree back to its original container destination.
   Never overlay old database files or mix keys and data from different captures.
   Start the same Omni version in isolation. Verify decryption, API health and
   expected resources before cutover. Prevent two instances using the same
   identity from reaching production. If verification fails, stop the restored
   instance and revert all mounts together to the untouched rollback copy.

Run the mock-only tests on Linux with `python3 -B -m unittest -v` here.
They use temporary directories and replace the Docker interface in memory.
