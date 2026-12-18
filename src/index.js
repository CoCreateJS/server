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

import fetch from '@cocreate/fetch';
import send from '@cocreate/send';
import config from '@cocreate/config';
import { uuid, getDeployment, getLocalIp, on, once, off, emit } from '@cocreate/utils';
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
    Object.assign(server, { on, once, off, emit });
    server.config = await config.init(server);

    const { host, organizationId } = await server.config.prompt({
        organizationId: '',
        host: ''
    });
    server.organizationId = organizationId || null;
    server.host = host || null;
    server.apiKey = server.config.get('apiKey');
    server.clusterId = server.config.get('clusterId');
    server.ports = server.config.get('ports');

    server.id = server.config.get('serverId') || uuid();
    server.config.set('serverId', server.id);

    server.deployment = server.config.get('deployment') || await getDeployment(server.id);
    server.config.set('deployment', server.deployment);
    server.ip = server.deployment.location.ip;

    server.localIp = server.config.get('localIp') || await getLocalIp();
    server.config.set('localIp', server.localIp);

    server.worker = await worker.init(server);
    server.fetch = fetch;

    server.evaluate = evaluate.init(server);
    server.db = await db.init(server);
    server.log = await log.init(server);
    // DB and logger bootstrap access persistence before Send can safely re-enter the DB.
    server.send = await send.init(server);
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

    await server.emit('server.ready', { await: true });

    if (server.isPrimary) {
        await server.worker.fork();
    }

} catch (error) {
    console.error('[@cocreate/server] Critical error during server bootstrap:', error);
    process.exit(1);
}
