import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { copyFileSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { createWriteStream } from 'node:fs';

const setupVersion = '2';
const markerPath = '/var/lib/cocreatews/host-setup-version';
const servicePath = '/etc/systemd/system/cocreatews.service';

function run(command, args, { capture = false } = {}) {
    return execFileSync(command, args, {
        encoding: 'utf8',
        stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit'
    });
}

function waitForService() {
    for (let attempt = 0; attempt < 90; attempt++) {
        try {
            run('systemctl', ['is-active', '--quiet', 'cocreatews']);
            const listeners = run('ss', ['-H', '-lnt'], { capture: true });
            if ([80, 443, 8090].every(port => new RegExp(`:${port}\\s`).test(listeners))) return;
        } catch {}
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2000);
    }
    throw new Error('CoCreate Server did not become ready on ports 80, 443 and 8090.');
}

async function installApplication(url) {
    const staging = mkdtempSync(join(tmpdir(), 'cocreate-app-'));
    try {
        const archive = join(staging, 'application.archive');
        if (url.startsWith('file:')) copyFileSync(fileURLToPath(url), archive);
        else if (url.startsWith('/')) copyFileSync(url, archive);
        else {
            if (!url.startsWith('https://')) throw new Error('Application URL must use HTTPS or a local path.');
            const response = await fetch(url, { redirect: 'error' });
            if (!response.ok || !response.body) throw new Error('Application download failed.');
            await pipeline(Readable.fromWeb(response.body), createWriteStream(archive));
        }
        mkdirSync('/opt/cocreatews', { recursive: true });
        run('tar', ['-xf', archive, '-C', '/opt/cocreatews']);
        if (!existsSync('/opt/cocreatews/index.js')) throw new Error('Application archive is missing index.js.');
    } finally {
        rmSync(staging, { recursive: true, force: true });
    }
}

export async function setupHost(bootstrapPath = '/root/.cocreate/bootstrap.json') {
    const osRelease = existsSync('/etc/os-release') ? readFileSync('/etc/os-release', 'utf8') : '';
    if (process.platform !== 'linux' || !/^ID=ubuntu$/m.test(osRelease)) {
        throw new Error('CoCreate host setup currently supports Ubuntu Linux only.');
    }
    if (process.getuid?.() !== 0) throw new Error('CoCreate host setup requires root privileges.');
    if (existsSync(markerPath) && run('cat', [markerPath], { capture: true }).trim() === setupVersion) return;

    const bootstrap = JSON.parse(readFileSync(bootstrapPath, 'utf8'));
    if (typeof bootstrap.application?.url !== 'string') throw new Error('Application URL is required.');
    await installApplication(bootstrap.application.url);
    const { startup, node, application, ...config } = bootstrap;
    mkdirSync('/root/.cocreate', { recursive: true, mode: 0o700 });
    const configPath = '/root/.cocreate/config.js';
    writeFileSync(configPath + '.tmp', 'export default ' + JSON.stringify(config, null, 2) + '\n', { mode: 0o600 });
    renameSync(configPath + '.tmp', configPath);

    run('apt-get', ['update']);
    run('apt-get', ['install', '-y', 'ufw']);
    run('ufw', ['default', 'deny', 'incoming']);
    run('ufw', ['default', 'allow', 'outgoing']);
    for (const port of [80, 443, 8090]) run('ufw', ['allow', `${port}/tcp`]);
    run('ufw', ['deny', '22/tcp']);
    run('ufw', ['--force', 'enable']);

    for (const unit of ['ssh.service', 'sshd.service', 'ssh.socket']) {
        try { run('systemctl', ['disable', '--now', unit]); } catch {}
        try { run('systemctl', ['mask', unit]); } catch {}
    }

    writeFileSync('/usr/local/bin/cocreatews-start', [
        '#!/usr/bin/env bash', 'set -euo pipefail',
        'cd /root',
        'exec /opt/cocreate-node/node /opt/cocreatews/index.js'
    ].join('\n') + '\n', { mode: 0o755 });
    writeFileSync(servicePath, [
        '[Unit]', 'Description=CoCreate Server', 'After=network-online.target', 'Wants=network-online.target', '',
        '[Service]', 'Type=simple', 'User=root', 'WorkingDirectory=/root', 'Environment=HOME=/root',
        'Environment=NODE_OPTIONS=--max-old-space-size-percentage=75',
        'ExecStart=/usr/local/bin/cocreatews-start', 'Restart=on-failure', 'RestartSec=5',
        '', '[Install]', 'WantedBy=multi-user.target'
    ].join('\n') + '\n');
    run('systemctl', ['daemon-reload']);
    run('systemctl', ['enable', '--now', 'cocreatews.service']);
    waitForService();

    mkdirSync('/var/lib/cocreatews', { recursive: true });
    writeFileSync(markerPath, `${setupVersion}\n`);
    console.log('CoCreate Ubuntu host setup complete.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    try {
        await setupHost(process.argv[2]);
    } catch (error) {
        console.error('[@cocreate/server] Host setup failed:', error);
        process.exitCode = 1;
    }
}
