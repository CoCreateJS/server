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
import config from '@cocreate/config';
import { uuid as newUuid } from '@cocreate/utils';
import { readFile } from 'node:fs/promises';
import db from '@cocreate/db';
import kms from '@cocreate/kms';
import authenticate from '@cocreate/authenticate';
import authorize from '@cocreate/authorize';
import api from '@cocreate/api';
import workflow from '@cocreate/workflow';
import { init as initEvaluate } from '@cocreate/evaluate';
import Log from '@cocreate/log';
import Worker from '@cocreate/worker';

try {
    server.config = await config.init(server);

    const { serverId, host, uuid } = await server.config.prompt({
        uuid: '',
        host: '',
        serverId: ''
    });

    server.id = serverId || newUuid();
    server.host = host || null;
    server.organizationId = uuid || null;
    server.uuid = uuid || null;
    server.evaluate = initEvaluate(server);
    server.db = await db.init(server);
    server.worker = await Worker.init(server);
    server.log = await Log.init(server);
    server.kms = await kms.init(server);

    server.authenticate = authenticate.init(server);
    server.authorize = authorize.init(server);
    server.api = await api.init(server);
    server.workflow = await workflow.init(server);

    if (server.isPrimary) {
        if (process.env.CLUSTER_SECRET) {
            const certificate = process.env.MESH_TLS_CERT;
            const privateKey = process.env.MESH_TLS_KEY;
            if (Boolean(certificate) !== Boolean(privateKey)) {
                throw new Error('Set both MESH_TLS_CERT and MESH_TLS_KEY.');
            }
            server.createMeshTLS = async ip => {
                if (!certificate) {
                    const { ensureLocalSelfSignedCert } = await import('@cocreate/tls');
                    return ensureLocalSelfSignedCert(ip);
                }
                const [cert, key] = await Promise.all([readFile(certificate), readFile(privateKey)]);
                return { cert, key };
            };
        }
        const autoscaler = await import('@cocreate/autoscaler');
        server.autoscaler = await autoscaler.init(server);
    }

    if (server.isWorker) {
        const { default: cron } = await import('@cocreate/cron');
        server.cron = cron.init(server);
        server.telemetry = await (await import('@cocreate/telemetry')).default.init(server);
        server.usage = await (await import('@cocreate/usage')).default.init(server);
        server.tls = await (await import('@cocreate/tls')).default.init(server);
        server.files = await (await import('@cocreate/file/server')).default.init(server);
        server.socket = new (await import('@cocreate/socket')).SocketServer(server);
        server.notification = await (await import('@cocreate/notification')).default.init(server);
        await (await import('@cocreate/users')).init(server);
        server.agent = await (await import('@cocreate/agent')).default.init(server);
        server.mcp = await (await import('@cocreate/mcp')).default.init(server);
    }

    await server.init();

} catch (error) {
    console.error('[@cocreate/server] Critical error during server bootstrap:', error);
    process.exit(1);
}
