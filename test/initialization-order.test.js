import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const source = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');

test('TLS and HTTP initialize in order before server.ready on every process', () => {
    const workerGuard = 'if (server.isWorker) {';
    const tls = source.indexOf("server.tls = await (await import('@cocreate/tls')).default.init(server);");
    const http = source.indexOf("server.http = await (await import('@cocreate/http')).default.init(server);");
    const ready = source.indexOf("await server.emit('server.ready', { await: true });");
    const guardBeforeTls = source.lastIndexOf(workerGuard, tls);
    const guardBeforeHttp = source.lastIndexOf(workerGuard, http);
    const guardAfterHttp = source.indexOf(workerGuard, http);

    assert.ok(tls >= 0 && http > tls && ready > http);
    assert.ok(source.indexOf('}', guardBeforeTls) < tls);
    assert.ok(source.indexOf('}', guardBeforeHttp) < http);
    assert.ok(guardAfterHttp > http && guardAfterHttp < ready);
    assert.ok(source.indexOf("server.files = await (await import('@cocreate/file/server')).default.init(server);", guardAfterHttp) < ready);
});
