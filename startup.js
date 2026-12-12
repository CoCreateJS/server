import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync, unlinkSync, chmodSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

function run(command, args = [], capture = false) {
    return execFileSync(command, args, { stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit', encoding: 'utf8' });
}

export async function connect(config, request = fetch) {
    const host = config.host;
    if (typeof host !== 'string' || !host) throw new Error('Provisioning host required.');
    const url = new URL(host.includes('://') ? host : 'https://' + host);
    if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Provisioning requires HTTPS.');
    url.pathname = '/';
    url.search = '';
    url.hash = '';
    if (!url.port && config.ports?.https) url.port = String(config.ports.https);
    const response = await request(url, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(30000),
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: 'Bearer ' + config.token },
        body: JSON.stringify({ execute: 'connect', organizationId: config.organizationId, host })
    });
    if (!response.ok) throw new Error('Provisioning HTTP request failed: ' + response.status);
    const data = await response.json();
    if (data?.success !== true || typeof data.apiKey !== 'string' || !data.apiKey)
        throw new Error('Server provisioning failed.');
    return data.apiKey;
}

function saveConfig(path, config) {
    writeFileSync(path + '.tmp', 'export default ' + JSON.stringify(config, null, 2) + '\n', { mode: 0o600 });
    chmodSync(path + '.tmp', 0o600);
    renameSync(path + '.tmp', path);
}

export async function provision(bootstrapPath = '/root/.cocreate/bootstrap.json') {
    const bootstrap = JSON.parse(readFileSync(bootstrapPath, 'utf8'));
    const { startup, node: _node, application, ...config } = bootstrap;
    const directory = join(homedir(), '.cocreate');
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    const path = join(directory, 'config.js');
    // Preserve the legacy shell handoff until startup.sh is migrated.
    if (startup?.standalone !== true) {
        saveConfig(path, config);
        return;
    }

    if (process.getuid() !== 0 || !/^ID=ubuntu$/m.test(readFileSync('/etc/os-release', 'utf8')))
        throw new Error('Host provisioning requires Ubuntu and root.');
    if (!existsSync('/opt/cocreatews/index.js')) throw new Error('Application distribution missing.');
    run('apt-get', ['update']);
    run('apt-get', ['install', '-y', 'ca-certificates', 'ufw', 'iproute2', 'libcap2-bin']);
    run('setcap', ['cap_net_bind_service=+ep', process.execPath]);
    if (!run('getcap', [process.execPath], true).includes('cap_net_bind_service=ep'))
        throw new Error('Node capability verification failed.');

    const existing = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8').trim().replace(/^export\s+default\s+/, '').replace(/;$/, '')) : {};
    if (existing.apiKey) {
        if (existing.organizationId !== config.organizationId || existing.host !== config.host)
            throw new Error('Existing configuration belongs to another deployment.');
        Object.assign(config, existing);
    } else if (!config.apiKey) {
        if (!config.token) throw new Error('Provisioning token required.');
        config.apiKey = await connect(config);
    }
    delete config.token;
    saveConfig(path, config);

    const lockdown = startup.lockdown !== false;
    const ports = config.ports || {};
    const tcp = [ports.http ?? 80, ports.https ?? 443, ports.socket ?? 8090, ports.dns ?? 53];
    const udp = [ports.dns ?? 53, ports.https ?? 443];
    for (const port of [...tcp, ...udp])
        if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid firewall port.');
    run('ufw', ['default', 'deny', 'incoming']);
    run('ufw', ['default', 'allow', 'outgoing']);
    for (const port of new Set(tcp)) run('ufw', ['allow', port + '/tcp']);
    for (const port of new Set(udp)) run('ufw', ['allow', port + '/udp']);
    // Retain recovery access until readiness succeeds.
    run('ufw', ['allow', '22/tcp']);
    run('ufw', ['--force', 'enable']);

    writeFileSync('/etc/systemd/system/cocreatews.service', [
        '[Unit]', 'Description=CoCreate Server', 'After=network-online.target', 'Wants=network-online.target',
        '[Service]', 'Type=simple', 'User=root', 'WorkingDirectory=/root',
        'ExecStart=/opt/cocreate-node/current/bin/node --experimental-quic --max-old-space-size-percentage=75 /opt/cocreatews/index.js',
        'Restart=on-failure', 'RestartSec=5', 'KillSignal=SIGTERM', 'TimeoutStopSec=110',
        'StandardOutput=journal+console', 'StandardError=journal+console',
        '[Install]', 'WantedBy=multi-user.target', ''
    ].join('\n'));
    run('systemctl', ['daemon-reload']);
    run('systemctl', ['enable', '--now', 'cocreatews.service']);
    let ready = false;
    for (let attempt = 0; attempt < 90; attempt++) {
        try {
            run('systemctl', ['is-active', '--quiet', 'cocreatews.service']);
            const listeners = run('ss', ['-H', '-lnt'], true);
            ready = tcp.slice(0, 3).every(port => listeners.split('\n').some(line => line.trim().split(/\s+/)[3]?.endsWith(':' + port)));
            if (ready) break;
        } catch {}
        await delay(2000);
    }
    if (!ready) throw new Error('CoCreate Server did not become ready.');
    if (lockdown) {
        for (const unit of ['ssh.socket', 'ssh.service', 'sshd.service']) {
            try { run('systemctl', ['disable', '--now', unit]); } catch {}
            try { run('systemctl', ['mask', unit]); } catch {}
        }
        run('ufw', ['--force', 'delete', 'allow', '22/tcp']);
        run('ufw', ['deny', '22/tcp']);
        if (run('ss', ['-H', '-lnt'], true).split('\n').some(line => line.trim().split(/\s+/)[3]?.endsWith(':22')))
            throw new Error('SSH listener remains active.');
    }
    unlinkSync(bootstrapPath);
}

export default async function startup(server) {
    const token = server.config.get('token');
    if (!token) return;
    if (!server.isPrimary) throw new Error('Provisioning must complete before workers start.');

    const path = join(homedir(), '.cocreate', 'config.js');
    const config = JSON.parse(readFileSync(path, 'utf8').trim()
        .replace(/^export\s+default\s+/, '').replace(/;$/, ''));
    if (config.token !== token) throw new Error('Provisioning token must be stored in the global configuration.');

    const data = await server.send({ execute: 'connect', transport: 'http', token });
    if (data?.success !== true || typeof data.apiKey !== 'string' || !data.apiKey)
        throw new Error('Server provisioning failed.');

    config.apiKey = data.apiKey;
    delete config.token;
    writeFileSync(path + '.tmp', 'export default ' + JSON.stringify(config, null, 2) + '\n', { mode: 0o600 });
    renameSync(path + '.tmp', path);
    server.config.set('apiKey', data.apiKey);
    server.config.delete('token');
    server.apiKey = data.apiKey;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    try {
        await provision(process.argv[2]);
    } catch {
        console.error('[@cocreate/server] Provisioning failed.');
        process.exitCode = 1;
    }
}
