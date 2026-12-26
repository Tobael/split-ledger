// =============================================================================
// Fair Money Relay — Server Entry Point
// =============================================================================

import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { WebSocketServer } from 'ws';
import { loadConfig, type RelayConfig } from './config.js';
import { SourceRateLimiter } from './rate-limiter.js';
import { clientIp, rateLimitSource } from './client-ip.js';
import { RelayDatabase } from './db.js';
import { createRestApi } from './rest-api.js';
import { createWsHandler, RoomManager } from './ws-handler.js';

export interface RelayServer {
    close(): Promise<void>;
    config: RelayConfig;
    address(): { port: number; host: string };
}

/**
 * Create and start the relay server.
 * Returns a handle to close it (for testing).
 */
export function startRelay(configOverrides?: Partial<RelayConfig>): RelayServer {
    const config = { ...loadConfig(), ...configOverrides };
    const db = new RelayDatabase(config.dbPath);
    const rooms = new RoomManager();

    // Hono app for REST
    const app = createRestApi(db, config);

    // Node HTTP server — dispatches REST to Hono, WS via upgrade
    const httpLimiter = new SourceRateLimiter(config.maxReadsPerIpPerMinute, 60_000, config.maxRateLimitSources);
    const httpServer = createServer(async (req: IncomingMessage, res: ServerResponse) => {
        try {
            if (!httpLimiter.consume(rateLimitSource(clientIp(req, config)))) {
                res.writeHead(429);
                res.end();
                return;
            }
            // Convert Node req to a Web Request for Hono
            const protocol = 'http';
            const host = req.headers.host ?? `localhost:${config.port}`;
            const url = `${protocol}://${host}${req.url ?? '/'}`;

            // The REST API has no request bodies.
            if (req.headers['transfer-encoding'] || Number(req.headers['content-length'] ?? 0) > 0) {
                res.writeHead(413, { Connection: 'close' });
                res.end();
                return;
            }

            const headers = new Headers();
            for (const [key, value] of Object.entries(req.headers)) {
                if (value) {
                    if (Array.isArray(value)) {
                        for (const v of value) headers.append(key, v);
                    } else {
                        headers.set(key, value);
                    }
                }
            }

            const webRequest = new Request(url, {
                method: req.method,
                headers,
            });

            const webResponse = await app.fetch(webRequest);

            // Convert Web Response back to Node res
            res.writeHead(webResponse.status, Object.fromEntries(webResponse.headers.entries()));
            const responseBody = await webResponse.arrayBuffer();
            res.end(Buffer.from(responseBody));
        } catch (err) {
            res.writeHead(500);
            res.end('Internal Server Error');
        }
    });

    // WebSocket server on same HTTP server
    const connectionsByIp = new Map<string, number>();
    let activeConnections = 0;
    const wss = new WebSocketServer({
        server: httpServer,
        maxPayload: config.maxWsMessageSizeBytes,
        verifyClient(info, done) {
            if (info.req.url !== "/ws/v3") {
                done(false, 426, "Protocol v3 required");
                return;
            }
            const ip = rateLimitSource(clientIp(info.req, config));
            const allowed = (connectionsByIp.get(ip) ?? 0) < config.maxConnectionsPerIp && activeConnections < config.maxConnections;
            done(allowed, 503, 'Connection limit exceeded');
        },
    });
    const wsHandler = createWsHandler(db, config, rooms);
    wss.on('connection', (ws, req) => {
        ws.on('error', () => ws.terminate());
        const ip = rateLimitSource(clientIp(req, config));
        const count = connectionsByIp.get(ip) ?? 0;
        activeConnections++;
        connectionsByIp.set(ip, count + 1);
        ws.once('close', () => {
            activeConnections--;
            const remaining = (connectionsByIp.get(ip) ?? 1) - 1;
            if (remaining > 0) connectionsByIp.set(ip, remaining);
            else connectionsByIp.delete(ip);
        });
        wsHandler(ws, req, ip);
    });

    // Start listening
    // Reserve room for HTTP requests and WebSocket handshakes.
    httpServer.maxConnections = config.maxConnections + 256;
    httpServer.maxHeadersCount = 100;
    httpServer.requestTimeout = 15_000;
    httpServer.headersTimeout = 10_000;
    httpServer.listen(config.port, config.host);

    // Periodic maintenance
    const pruneInterval = setInterval(() => {
        if (config.operationRetentionDays > 0) db.pruneOldOperations(config.operationRetentionDays);
        db.pruneEmptyNamespaces();
    }, 60 * 60 * 1000);

    return {
        config,
        address() {
            const addr = httpServer.address();
            if (typeof addr === 'string' || addr === null) {
                return { port: config.port, host: config.host };
            }
            return { port: addr.port, host: addr.address };
        },
        async close() {
            if (pruneInterval) clearInterval(pruneInterval);
            // Close all WebSocket connections
            for (const client of wss.clients) {
                client.close(1000, 'Server shutting down');
            }
            wss.close();
            await new Promise<void>((resolve, reject) => {
                httpServer.close((err) => (err ? reject(err) : resolve()));
            });
            db.close();
        },
    };
}

// ─── CLI entry point ───
const isMain = process.argv[1]?.endsWith('server.ts') || process.argv[1]?.endsWith('server.js');
if (isMain) {
    const relay = startRelay();
    const addr = relay.address();
    console.log(`Fair Money Relay listening on ${addr.host}:${addr.port}`);
    let shuttingDown = false;
    const shutdown = async () => {
        if (shuttingDown) return;
        shuttingDown = true;
        console.log('Shutting down...');
        await relay.close();
        process.exit(0);
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
}
