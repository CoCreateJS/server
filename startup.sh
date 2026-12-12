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
apt-get install -y ca-certificates curl tar xz-utils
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
    local expected actual filename
    filename="${1##*/}"
    if download "$1.sha256" "$2.sha256"; then
        read -r expected _ < "$2.sha256"
    else
        download "${1%/*}/SHASUMS256.txt" "$2.sha256"
        expected="$(awk -v name="$filename" '$2 == name || $2 == "*" name {print $1}' "$2.sha256")"
    fi
    [[ "$expected" =~ ^[[:xdigit:]]{64}$ ]]
    actual="$(sha256sum "$2")"
    [[ "${actual%% *}" == "${expected,,}" ]] || { echo "Archive checksum mismatch" >&2; exit 1; }
}

verified_archive "$NODE_URL" "$STAGING/node.tar.gz"
mkdir "$STAGING/node"
tar -xf "$STAGING/node.tar.gz" -C "$STAGING/node"
NODE_ROOT="$STAGING/node"
if [[ ! -x "$NODE_ROOT/bin/node" ]]; then
    shopt -s nullglob
    candidates=()
    for directory in "$NODE_ROOT"/*/; do
        [[ ! -x "${directory}bin/node" ]] || candidates+=("$directory")
    done
    [[ "${#candidates[@]}" == 1 ]] || { echo "Expected one Node distribution" >&2; exit 1; }
    NODE_ROOT="${candidates[0]%/}"
fi
NODE="$NODE_ROOT/bin/node"
test -x "$NODE"
case "$(uname -m)" in
    x86_64) ARCH=x64 ;;
    aarch64) ARCH=arm64 ;;
    *) echo "Unsupported host architecture" >&2; exit 1 ;;
esac
[[ "$("$NODE" -p 'process.platform + ":" + process.arch')" == "linux:$ARCH" ]]
VERSION="$("$NODE" --version)"
[[ "$VERSION" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]
DIGEST="$(sha256sum "$STAGING/node.tar.gz")"
RUNTIME="/opt/cocreate-node/$VERSION-${DIGEST:0:16}"
install -d -m 755 /opt/cocreate-node
if [[ ! -d "$RUNTIME" ]]; then
    cp -a "$NODE_ROOT" "$RUNTIME.tmp-$"
    mv -T "$RUNTIME.tmp-$" "$RUNTIME"
fi
[[ "$("$RUNTIME/bin/node" --version)" == "$VERSION" ]]
[[ "$("$RUNTIME/bin/node" -p 'process.platform + ":" + process.arch')" == "linux:$ARCH" ]]
ln -sfnT "$RUNTIME" /opt/cocreate-node/current
NODE=/opt/cocreate-node/current/bin/node

verified_archive "$APPLICATION_URL" "$STAGING/application.tar.gz"
mkdir "$STAGING/application"
tar -xf "$STAGING/application.tar.gz" -C "$STAGING/application"
test -f "$STAGING/application/index.js"
test -f "$STAGING/application/startup.js"
"$NODE" --check "$STAGING/application/startup.js"
# The standalone provisioning path owns all host and service setup.
install -d -m 755 /opt/cocreatews
cp -a "$STAGING/application/." /opt/cocreatews/
"$NODE" /opt/cocreatews/startup.js "$BOOTSTRAP"
