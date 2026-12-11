import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export async function provision(bootstrapPath = '/root/.cocreate/bootstrap.json') {
    const bootstrap = JSON.parse(readFileSync(bootstrapPath, 'utf8'));
    const { startup, node, application, ...config } = bootstrap;
    // Network credential exchange will be added here before service startup.
    mkdirSync('/root/.cocreate', { recursive: true, mode: 0o700 });
    const path = '/root/.cocreate/config.js';
    writeFileSync(path + '.tmp', 'export default ' + JSON.stringify(config, null, 2) + '\n', { mode: 0o600 });
    renameSync(path + '.tmp', path);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    try {
        await provision(process.argv[2]);
    } catch {
        console.error('[@cocreate/server] Provisioning failed.');
        process.exitCode = 1;
    }
}
