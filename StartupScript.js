/** Minimal Ubuntu cloud-init launcher. Artifact URLs are supplied in bootstrapConfigBase64. */
const startupScript = `#!/usr/bin/env bash
set -euo pipefail
umask 077

bootstrapConfigBase64={{bootstrapConfigBase64}}
apt-get update
apt-get install -y ca-certificates curl tar xz-utils python3
install -d -m 700 /root/.cocreate /opt/cocreatews /opt/cocreate-node
printf '%s' "$bootstrapConfigBase64" | base64 --decode > /root/.cocreate/bootstrap.json
unset bootstrapConfigBase64

read_url() {
    python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))[sys.argv[2]]["url"])' /root/.cocreate/bootstrap.json "$1"
}
download() {
    case "$1" in
        https://*|file://*) curl --fail --location --retry 3 --proto '=https,file' --proto-redir '=https' "$1" -o "$2" ;;
        /*) cp -- "$1" "$2" ;;
        *) echo "Unsupported artifact location" >&2; exit 1 ;;
    esac
}
STAGING=$(mktemp -d)
trap 'rm -rf "$STAGING"' EXIT
download "$(read_url node)" "$STAGING/node.archive"
tar -xf "$STAGING/node.archive" -C "$STAGING"
NODE=$(find "$STAGING" -type f -name node -print -quit)
test -n "$NODE"
install -m 755 "$NODE" /opt/cocreate-node/node
/opt/cocreate-node/node --version
download "$(read_url startup)" /opt/cocreatews/provision.mjs
/opt/cocreate-node/node /opt/cocreatews/provision.mjs /root/.cocreate/bootstrap.json
`;

export default startupScript;
