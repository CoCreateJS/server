/** Minimal Ubuntu cloud-init launcher. */
const startupScript = `#!/usr/bin/env bash
set -euo pipefail
umask 077
install -d -m 700 /root/.cocreate
printf '%s' '{{bootstrapConfigBase64}}' | base64 --decode > /root/.cocreate/bootstrap.json
command -v python3 >/dev/null && command -v curl >/dev/null || {
    apt-get update
    apt-get install -y python3 curl ca-certificates
}
STARTUP_URL=$(python3 -c 'import json; print(json.load(open("/root/.cocreate/bootstrap.json"))["startup"]["url"])')
case "$STARTUP_URL" in
    https://*|file://*) curl --fail --location --retry 3 --proto '=https,file' --proto-redir '=https' "$STARTUP_URL" -o /root/.cocreate/startup.sh ;;
    /*) cp -- "$STARTUP_URL" /root/.cocreate/startup.sh ;;
    *) echo "Unsupported startup location" >&2; exit 1 ;;
esac
exec bash /root/.cocreate/startup.sh /root/.cocreate/bootstrap.json
`;
export default startupScript;
