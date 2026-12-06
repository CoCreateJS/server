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

import server from '@cocreate/cluster';
import fetch from '@cocreate/fetch';
import config from '@cocreate/config';
import { uuid } from '@cocreate/utils';
import db from '@cocreate/db';
import kms from '@cocreate/kms';
import authenticate from '@cocreate/authenticate';
import authorize from '@cocreate/authorize';
import api from '@cocreate/api';
import workflow from '@cocreate/workflow';
import evaluate from '@cocreate/evaluate';
import log from '@cocreate/log';
import worker from '@cocreate/worker';

try {
    server.config = await config.init(server);

    const { serverId, host, organizationId, isDNS, isProxy } = await server.config.prompt({
        organizationId: '',
        host: '',
        serverId: '',
        isDNS: server.isDNS,
        isProxy: server.isProxy
    });

    server.id = serverId || uuid();
    server.host = host || null;
    server.organizationId = organizationId || null;
    const configuredDNS = isDNS ?? server.config.get('isDNS');
    const configuredProxy = isProxy ?? server.config.get('isProxy');
    if (configuredDNS !== undefined && configuredDNS !== null)
        server.isDNS = configuredDNS === true || configuredDNS === 'true';
    if (configuredProxy !== undefined && configuredProxy !== null)
        server.isProxy = configuredProxy === true || configuredProxy === 'true';

    // Resolve both process responsibilities before initializing modules.
    server.workers.configureWorkers(server.config.get('workers'));

    server.evaluate = evaluate.init(server);
    server.db = await db.init(server);
    server.worker = await worker.init(server);
    server.log = await log.init(server);
    server.kms = await kms.init(server);

    server.authenticate = authenticate.init(server);
    server.authorize = authorize.init(server);
    server.api = await api.init(server);
    server.workflow = await workflow.init(server);
    server.fetch = fetch;

    if (server.isPrimary) {
        server.autoscaler = await (await import('@cocreate/autoscaler')).default.init(server);
    }

    if (server.isWorker) {
        server.udp = await (await import('@cocreate/udp')).default.init(server);
        if (server.config.get('tcp.enabled') !== false) {
            try {
                server.tcp = await (await import('@cocreate/tcp')).default.init(server);
            } catch (error) {
                if (error.code !== 'ERR_MODULE_NOT_FOUND' || !error.message.includes("'@cocreate/tcp'")) throw error;
            }
        }
        server.dns = await (await import('@cocreate/dns')).default.init(server);
        server.cron = await (await import('@cocreate/cron')).default.init(server);
        server.telemetry = await (await import('@cocreate/telemetry')).default.init(server);
        server.usage = await (await import('@cocreate/usage')).default.init(server);
        server.tls = await (await import('@cocreate/tls')).default.init(server);
        server.http = await (await import('@cocreate/http')).default.init(server);
        server.files = await (await import('@cocreate/file/server')).default.init(server);
        server.socket = new (await import('@cocreate/socket')).SocketServer(server, undefined, { deferAttach: true });
        server.notification = await (await import('@cocreate/notification')).default.init(server);
        server.agent = await (await import('@cocreate/agent')).default.init(server);
        server.mcp = await (await import('@cocreate/mcp')).default.init(server);
        await (await import('@cocreate/users')).init(server);
    }

    await server.init();

} catch (error) {
    console.error('[@cocreate/server] Critical error during server bootstrap:', error);
    process.exit(1);
}
