#!/bin/bash
set -eu
umask 077
issuer=https://companion.example.org
target=https://omni.example.org
image=holblin/talos-companion@sha256:REPLACE_WITH_RELEASE_DIGEST
exec 9>/run/companion-omni.lock
flock -n 9 || exit 0
dir=$(mktemp -d /tmp/companion-omni.XXXXXXXX)
id=$(docker create "$image")
trap 'docker rm -v "$id" >/dev/null' EXIT
docker cp "$id:/talos-companion" "$dir/helper"
chmod 700 "$dir/helper"
docker rm -v "$id" >/dev/null
trap - EXIT
nohup "$dir/helper" --omni-host "$issuer" "$target" </dev/null >"$dir/status" 2>&1 9>&9 &
echo "$!" > /run/companion-omni.pid
sleep 2
docker exec talos-companion /talos-companion --omni-host-check "$issuer" "$target"
