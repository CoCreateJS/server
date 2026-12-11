/********************************************************************************
 * Copyright (C) 2026 CoCreate and Contributors.
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published
 * by the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program. If not, see <https://www.gnu.org/licenses/>.
 *
 ********************************************************************************/

import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import fetch from '@cocreate/fetch';
import send from '@cocreate/send';
import config from '@cocreate/config';
import events from '@cocreate/events';
import { uuid, getDeployment, serverQuery } from '@cocreate/utils';
import db from '@cocreate/db';
import kms from '@cocreate/kms';
import authenticate from '@cocreate/authenticate';
import authorize from '@cocreate/authorize';
import api from '@cocreate/api';
import workflow from '@cocreate/workflow';
import evaluate from '@cocreate/evaluate';
import log from '@cocreate/log';
import worker from '@cocreate/worker';
import state from '@cocreate/state';

const server = {};

try {
    Object.assign(server, events);
    server.config = await config.init(server);

    const { serverId, host, organizationId, clusterId } = await server.config.prompt({
        organizationId: '',
        host: '',
        serverId: '',
        clusterId: ''
    });

    server.worker = await worker.init(server, server.config.get('workers'));
    server.id = server.isPrimary ? (serverId || process.env.serverId || uuid()) : process.env.serverId;
    if (!server.id) throw new Error('Missing server identity in fork');
    if (server.isPrimary && !serverId) await server.config.prompt({ serverId: { value: server.id } });
    process.env.serverId = server.id;
    server.clusterId = clusterId || process.env.clusterId || null;
    if (server.clusterId) process.env.clusterId = server.clusterId;
    else delete process.env.clusterId;
    server.host = host || null;
    server.organizationId = organizationId || null;

    server.deployment = await getDeployment(server.id);
    server.ip = server.deployment.location.ip;

    server.fetch = fetch;
    server.send = await send.init(server);
    server.apiKey = server.config.get('apiKey');

    const entryDirectory = dirname(resolve(process.argv[1]));
    const startupPath = resolve(entryDirectory, 'startup.js');
    const { default: startup } = await import(/* webpackIgnore: true */ pathToFileURL(
        existsSync(startupPath) ? startupPath : resolve(entryDirectory, '../startup.js')
    ).href);
    await startup(server);

    server.evaluate = evaluate.init(server);
    server.db = await db.init(server);

    server.log = await log.init(server);
    server.kms = await kms.init(server);

    server.authenticate = authenticate.init(server);
    server.authorize = authorize.init(server);
    server.api = await api.init(server);
    server.workflow = await workflow.init(server);
    server.socket = await (await import('@cocreate/socket')).SocketServer.init(server);
    server.state = await state.init(server);

    if (server.isPrimary) {
        server.autoscaler = await (await import('@cocreate/autoscaler')).default.init(server);
    }

    if (server.isWorker) {
        server.udp = await (await import('@cocreate/udp')).default.init(server);
        server.tcp = await (await import('@cocreate/tcp')).default.init(server);
        server.dns = await (await import('@cocreate/dns')).default.init(server);
        server.tls = await (await import('@cocreate/tls')).default.init(server);
        server.smtp = await (await import('@cocreate/smtp')).default.init(server);
        server.quic = await (await import('@cocreate/quic')).default.init(server);
        server.http = await (await import('@cocreate/http')).default.init(server);
        server.files = await (await import('@cocreate/file/server')).default.init(server);
        server.telemetry = await (await import('@cocreate/telemetry')).default.init(server);
        server.usage = await (await import('@cocreate/usage')).default.init(server);
        server.notification = await (await import('@cocreate/notification')).default.init(server);
        server.agent = await (await import('@cocreate/agent')).default.init(server);
        server.cron = await (await import('@cocreate/cron')).default.init(server);
        server.mcp = await (await import('@cocreate/mcp')).default.init(server);
        await (await import('@cocreate/users')).init(server);
    }

    if (server.isPrimary) {
        const response = await server.db.execute({
            execute: 'db.object.read', array: 'servers',
            filter: { query: serverQuery(server.id), limit: 1 },
            organizationId: server.organizationId, host: server.host
        });
        if (!response || response.success === false ||
            (Array.isArray(response.error) ? response.error.length : response.error) ||
            !Array.isArray(response.object)) {
            throw new Error('Unable to read the saved server deployment.');
        }
        await server.db.execute(server.state.getServerObject({ logs: [] }));
        const initialWorkerStates = server.workers.initialState(response.object[0]);
        const workerResponse = await server.db.execute(server.state.getServerObject(initialWorkerStates));
        if (workerResponse?.error?.length || (workerResponse?.error && !Array.isArray(workerResponse.error)))
            console.warn('[@cocreate/server] Could not update the worker profile:', workerResponse.error);
        await server.state.save('running');
        await server.worker.fork();
    }

    if (server.isWorker) {
        await server.state.loadStateConfig();
        server.socket?.attach();
        if (server.state.isCordon || server.state.isCordoned || server.state.isDraining || server.state.isShuttingDown)
            await server.emit('state.cordon', { value: true, await: true });
        await server.emit('server.ready', { await: true });
        await server.state.save('running');
    }

} catch (error) {
    console.error('[@cocreate/server] Critical error during server bootstrap:', error);
    process.exit(1);
}
