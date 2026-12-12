import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function provision(bootstrapPath = '/root/.cocreate/bootstrap.json') {
    const bootstrap = JSON.parse(readFileSync(bootstrapPath, 'utf8'));
    const { startup, node: _node, application, ...config } = bootstrap;
    mkdirSync('/root/.cocreate', { recursive: true, mode: 0o700 });
    const path = '/root/.cocreate/config.js';
    writeFileSync(path + '.tmp', 'export default ' + JSON.stringify(config, null, 2) + '\n', { mode: 0o600 });
    renameSync(path + '.tmp', path);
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
