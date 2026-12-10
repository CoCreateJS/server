/** Ubuntu cloud-init script used to bootstrap a CoCreate Server runtime archive. */
const startupScript = `#!/usr/bin/env bash
set -euo pipefail
umask 077

ARCHIVE_URL={{binaryUrl}}
organizationId={{organizationId}}
serverId={{serverId}}
clusterId={{clusterId}}
host={{host}}
bootstrapConfigBase64={{bootstrapConfigBase64}}
INSTALL_DIR=/opt/cocreatews

apt-get update
apt-get install -y ca-certificates curl libcap2-bin tar
mkdir -p "$INSTALL_DIR"
curl --fail --location --retry 3 "$ARCHIVE_URL" -o /tmp/cocreate-server.tar.gz
tar -xzf /tmp/cocreate-server.tar.gz -C "$INSTALL_DIR"
chmod 755 "$INSTALL_DIR/node"
setcap cap_net_bind_service=+ep "$INSTALL_DIR/node"

install -d -m 700 /root/.cocreate
printf '%s' "$bootstrapConfigBase64" | base64 --decode > /root/.cocreate/config.js
"$INSTALL_DIR/node" -e '
const fs = require("node:fs");
const path = "/root/.cocreate/config.js";
const config = JSON.parse(fs.readFileSync(path, "utf8"));
Object.assign(config, Object.fromEntries(
    ["organizationId", "serverId", "clusterId", "host"].map((key, index) => [key, process.argv[index + 1]])
));
for (const key of ["organization_id", "server_id", "cluster_id"]) delete config[key];
fs.writeFileSync(path, "export default " + JSON.stringify(config, null, 2) + String.fromCharCode(10), { mode: 0o600 });
' "$organizationId" "$serverId" "$clusterId" "$host"
chmod 600 /root/.cocreate/config.js

exec "$INSTALL_DIR/node" "$INSTALL_DIR/startup.js"
`;

export default startupScript;
