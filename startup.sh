#!/usr/bin/env bash
set -euo pipefail
umask 077

BOOTSTRAP="${1:-/root/.cocreate/bootstrap.json}"
[[ "$(id -u)" == 0 ]] || { echo "Host setup requires root" >&2; exit 1; }
grep -q '^ID=ubuntu$' /etc/os-release || { echo "Ubuntu required" >&2; exit 1; }
apt-get update
apt-get install -y ca-certificates curl tar xz-utils python3 ufw iproute2 libcap2-bin
install -d -m 700 /root/.cocreate /opt/cocreatews /opt/cocreate-node
STAGING=$(mktemp -d)
trap 'rm -rf "$STAGING"' EXIT

read_url() {
    python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))[sys.argv[2]]["url"])' "$BOOTSTRAP" "$1"
}
download() {
    case "$1" in
        https://*|file://*) curl --fail --location --retry 3 --proto '=https,file' --proto-redir '=https' "$1" -o "$2" ;;
        /*) cp -- "$1" "$2" ;;
        *) echo "Unsupported artifact location" >&2; exit 1 ;;
    esac
}
download "$(read_url node)" "$STAGING/node.archive"
mkdir "$STAGING/node"
tar -xf "$STAGING/node.archive" -C "$STAGING/node"
NODE=$(find "$STAGING/node" -type f -name node -print -quit)
test -n "$NODE"
install -m 755 "$NODE" /opt/cocreate-node/node
setcap cap_net_bind_service=+ep /opt/cocreate-node/node
getcap /opt/cocreate-node/node | grep -Eq 'cap_net_bind_service=ep/opt/cocreate-node/node --version

download "$(read_url application)" "$STAGING/application.archive"
tar -xf "$STAGING/application.archive" -C /opt/cocreatews
test -f /opt/cocreatews/index.js
test -f /opt/cocreatews/startup.js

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
exec /opt/cocreate-node/node /opt/cocreatews/index.js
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
/opt/cocreate-node/node /opt/cocreatews/startup.js "$BOOTSTRAP"
systemctl daemon-reload
systemctl enable --now cocreatews.service
for ((attempt=0; attempt<90; attempt++)); do
    if systemctl is-active --quiet cocreatews; then
        listeners=$(ss -H -lnt)
        if grep -Eq ':80[[:space:]]' <<< "$listeners" &&
           grep -Eq ':443[[:space:]]' <<< "$listeners" &&
           grep -Eq ':8090[[:space:]]' <<< "$listeners"; then
            mkdir -p /var/lib/cocreatews
            printf '3\n' > /var/lib/cocreatews/host-setup-version
            echo "CoCreate Ubuntu host setup complete."
            exit 0
        fi
    fi
    sleep 2
done
echo "CoCreate Server did not become ready on ports 80, 443 and 8090." >&2
exit 1

/opt/cocreate-node/node --version

download "$(read_url application)" "$STAGING/application.archive"
tar -xf "$STAGING/application.archive" -C /opt/cocreatews
test -f /opt/cocreatews/index.js
test -f /opt/cocreatews/startup.js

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
exec /opt/cocreate-node/node /opt/cocreatews/index.js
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
/opt/cocreate-node/node /opt/cocreatews/startup.js "$BOOTSTRAP"
systemctl daemon-reload
systemctl enable --now cocreatews.service
for ((attempt=0; attempt<90; attempt++)); do
    if systemctl is-active --quiet cocreatews; then
        listeners=$(ss -H -lnt)
        if grep -Eq ':80[[:space:]]' <<< "$listeners" &&
           grep -Eq ':443[[:space:]]' <<< "$listeners" &&
           grep -Eq ':8090[[:space:]]' <<< "$listeners"; then
            mkdir -p /var/lib/cocreatews
            printf '3\n' > /var/lib/cocreatews/host-setup-version
            echo "CoCreate Ubuntu host setup complete."
            exit 0
        fi
    fi
    sleep 2
done
echo "CoCreate Server did not become ready on ports 80, 443 and 8090." >&2
exit 1
