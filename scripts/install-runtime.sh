#!/bin/sh
# Run only as a trusted VPS administrator, NOT inside a managed project.
set -eu
umask 077
[ "$(id -u)" = 0 ] || { echo 'Run as root on the Docker host.' >&2; exit 1; }
project=${1:-}
case "$project" in ''|*[!a-z0-9_-]*|[-_]*) echo 'Usage: sudo sh scripts/install-runtime.sh <actual-compose-project-name>' >&2; exit 1;; esac
pin=231e89bc4c25a66a2ee3df50100a6faa5acd1693
expected_blob=f8cd70ddba34192a37d95686a57e9d9af9a57c10
network="${project}_control"
broker="nod-runtime-${project}"
workspace="nod-workspace-${project}"
browser="nod-browser-${project}"
image=node:24.21.0-bookworm-slim@sha256:d6aa754f16b3197301076f047b5def2f02ea1dbbc2ca920407d46d7ec7f87b20
# Require an existing private Compose control network and the exact target containers.
[ "$(docker network inspect --format '{{.Internal}}' "$network")" = true ]
[ "$(docker network inspect --format '{{index .Labels "com.docker.compose.project"}}' "$network")" = "$project" ]
[ "$(docker network inspect --format '{{index .Labels "com.docker.compose.network"}}' "$network")" = control ]
for service in workspace browser; do
  target="nod-${service}-${project}"
  [ "$(docker inspect --type container --format '{{index .Config.Labels "com.docker.compose.project"}}' "$target")" = "$project" ]
  [ "$(docker inspect --type container --format '{{index .Config.Labels "com.docker.compose.service"}}' "$target")" = "$service" ]
done
if docker inspect --type container "$broker" >/dev/null 2>&1; then
  echo "Broker $broker already exists; inspect it first. Remove explicitly before reinstalling." >&2
  exit 1
fi
dir="/var/lib/stackport-nod/$project"
install -d -m 0700 "$dir"
tmp=$(mktemp "$dir/proxy.XXXXXX")
trap 'rm -f "$tmp"' EXIT HUP INT TERM
curl --fail --silent --show-error --location "https://raw.githubusercontent.com/n8n-io/nod/$pin/deployment/self-host/docker-proxy.mjs" -o "$tmp"
[ "$(git hash-object "$tmp")" = "$expected_blob" ] || { echo 'Upstream runtime checksum mismatch.' >&2; exit 1; }
mv "$tmp" "$dir/docker-proxy.mjs"
chmod 0400 "$dir/docker-proxy.mjs"
docker run -d --name "$broker" --restart unless-stopped --init \
  --label "com.stackport-nod.project=$project" \
  --network "$network" --network-alias runtime \
  --read-only --cap-drop ALL --security-opt no-new-privileges:true \
  --pids-limit 64 --memory 128m \
  --env "WORKSPACE_CONTAINER=$workspace" --env "BROWSER_CONTAINER=$browser" \
  --mount type=bind,src=/var/run/docker.sock,dst=/var/run/docker.sock \
  --mount "type=bind,src=$dir/docker-proxy.mjs,dst=/app/docker-proxy.mjs,readonly" \
  "$image" node /app/docker-proxy.mjs
echo "Runtime attached to $network. No host port is published."
