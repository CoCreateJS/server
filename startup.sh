#!/usr/bin/env bash
set -euo pipefail
umask 077

BOOTSTRAP="${1:-/root/.cocreate/bootstrap.json}"
[[ "$(id -u)" == 0 ]] || { echo "Host setup requires root" >&2; exit 1; }
grep -q '^ID=ubuntu$' /etc/os-release || { echo "Ubuntu required" >&2; exit 1; }
apt-get update
apt-get install -y ca-certificates curl tar python3 ufw iproute2 libcap2-bin
install -d -m 700 /root/.cocreate /opt/cocreatews
STAGING="$(mktemp -d)"
trap 'rm -rf "$STAGING"' EXIT

APPLICATION_URL="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["application"]["url"])' "$BOOTSTRAP")"
case "$APPLICATION_URL" in
    https://*) curl --fail --location --retry 3 --proto '=https' --proto-redir '=https' "$APPLICATION_URL" -o "$STAGING/application.tar.gz" ;;
    /*) cp -- "$APPLICATION_URL" "$STAGING/application.tar.gz" ;;
    *) echo "Application URL must be HTTPS or a local absolute path" >&2; exit 1 ;;
esac
tar -xzf "$STAGING/application.tar.gz" -C /opt/cocreatews
test -f /opt/cocreatews/index.js
test -x /opt/cocreatews/install-node-runtime.sh
/opt/cocreatews/install-node-runtime.sh /opt/cocreate-node
NODE=/opt/cocreate-node/current/bin/node
NODE_REAL="$(readlink -f "$NODE")"
setcap cap_net_bind_service=+ep "$NODE_REAL"
getcap "$NODE_REAL" | grep -q 'cap_net_bind_service=ep'

ufw default deny incoming
ufw default allow outgoing
for port in 80 443 8090 53; do ufw allow "$port/tcp"; done
for port in 53 443; do ufw allow "$port/udp"; done
ufw deny 22/tcp
ufw --force enable
for unit in ssh.service sshd.service ssh.socket; do
    systemctl disable --now "$unit" || true
    systemctl mask "$unit" || true
done

cat > /usr/local/bin/cocreatews-start <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
cd /root
exec /opt/cocreate-node/current/bin/node --experimental-quic /opt/cocreatews/index.js
EOF
chmod 755 /usr/local/bin/cocreatews-start
cat > /etc/systemd/system/cocreatews.service <<'EOF'
[Unit]
Description=CoCreate Server
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=root
WorkingDirectory=/root
Environment=HOME=/root
Environment=NODE_OPTIONS=--max-old-space-size-percentage=75
ExecStart=/usr/local/bin/cocreatews-start
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF
"$NODE" --experimental-quic /opt/cocreatews/startup.js "$BOOTSTRAP"
systemctl daemon-reload
systemctl enable --now cocreatews.service
for ((attempt=0; attempt<90; attempt++)); do
    if systemctl is-active --quiet cocreatews; then
        listeners=$(ss -H -lnt)
        if grep -Eq ':80[[:space:]]' <<< "$listeners" &&
           grep -Eq ':443[[:space:]]' <<< "$listeners" &&
           grep -Eq ':8090[[:space:]]' <<< "$listeners"; then
            mkdir -p /var/lib/cocreatews
            printf '4\n' > /var/lib/cocreatews/host-setup-version
            echo "CoCreate Ubuntu host setup complete."
            exit 0
        fi
    fi
    sleep 2
done
echo "CoCreate Server did not become ready on ports 80, 443 and 8090." >&2
exit 1
