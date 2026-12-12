#!/usr/bin/env bash
set -euo pipefail
umask 077

# Usage: server.sh APPLICATION_URL INSTALL_ROOT
APPLICATION_URL="${1:?Application archive URL required}"
INSTALL_ROOT="${2:?Installation directory required}"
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

verified_archive "$APPLICATION_URL" "$STAGING/application.tar.gz"
mkdir "$STAGING/application"
tar -xf "$STAGING/application.tar.gz" -C "$STAGING/application"
test -f "$STAGING/application/index.js"
test -f "$STAGING/application/install/startup.js"
install -d -m 755 "$INSTALL_ROOT"
cp -a "$STAGING/application/." "$INSTALL_ROOT/"
