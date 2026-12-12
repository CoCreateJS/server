#!/usr/bin/env bash
set -euo pipefail
umask 077

# Usage: startup.sh NODE_URL APPLICATION_URL [BOOTSTRAP_PATH]
NODE_URL="${1:?Node archive URL required}"
APPLICATION_URL="${2:?Application archive URL required}"
BOOTSTRAP="${3:-/root/.cocreate/bootstrap.json}"
[[ "$(id -u)" == 0 ]] || { echo "Host setup requires root" >&2; exit 1; }
grep -q '^ID=ubuntu$' /etc/os-release || { echo "Ubuntu required" >&2; exit 1; }
test -f "$BOOTSTRAP"
apt-get update
apt-get install -y ca-certificates curl tar
STAGING="$(mktemp -d)"
trap 'rm -rf "$STAGING"' EXIT

download() {
    case "$1" in
        https://*) curl --fail --location --retry 3 --proto '=https' --proto-redir '=https' "$1" -o "$2" ;;
        /*) cp -- "$1" "$2" ;;
        *) echo "Archive URL must be HTTPS or a local absolute path" >&2; exit 1 ;;
    esac
}

verified_archive() {
    download "$1" "$2"
    download "$1.sha256" "$2.sha256"
    local expected actual
    read -r expected _ < "$2.sha256"
    [[ "$expected" =~ ^[[:xdigit:]]{64}$ ]]
    actual="$(sha256sum "$2")"
    [[ "${actual%% *}" == "${expected,,}" ]] || { echo "Archive checksum mismatch" >&2; exit 1; }
}

verified_archive "$NODE_URL" "$STAGING/node.tar.gz"
mkdir "$STAGING/node"
tar -xzf "$STAGING/node.tar.gz" -C "$STAGING/node"
NODE="$STAGING/node/bin/node"
test -x "$NODE"
"$NODE" --experimental-quic --input-type=module -e 'if (!process.features.quic) process.exit(1); await import("node:quic");'
VERSION="$("$NODE" --version)"
[[ "$VERSION" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]
DIGEST="$(sha256sum "$STAGING/node.tar.gz")"
RUNTIME="/opt/cocreate-node/$VERSION-${DIGEST:0:16}"
install -d -m 755 /opt/cocreate-node
if [[ ! -d "$RUNTIME" ]]; then
    cp -a "$STAGING/node" "$RUNTIME"
fi
"$RUNTIME/bin/node" --experimental-quic --input-type=module -e 'if (!process.features.quic) process.exit(1); await import("node:quic");'
ln -sfn "$RUNTIME" /opt/cocreate-node/current
NODE=/opt/cocreate-node/current/bin/node

verified_archive "$APPLICATION_URL" "$STAGING/application.tar.gz"
mkdir "$STAGING/application"
tar -xzf "$STAGING/application.tar.gz" -C "$STAGING/application"
test -f "$STAGING/application/index.js"
test -f "$STAGING/application/startup.js"
"$NODE" --check "$STAGING/application/startup.js"
# The standalone provisioning path owns all host and service setup.
"$NODE" --input-type=module -e 'import fs from "node:fs"; const config = JSON.parse(fs.readFileSync(process.argv[1], "utf8")); if (config.startup?.standalone !== true) throw new Error("startup.standalone must be true");' "$BOOTSTRAP"
install -d -m 755 /opt/cocreatews
cp -a "$STAGING/application/." /opt/cocreatews/
"$NODE" --experimental-quic /opt/cocreatews/startup.js "$BOOTSTRAP"
