import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { startRelay as createRelay, type RelayServer } from '../server.js';

const capability = 'A'.repeat(43);
const wrongCapability = 'B'.repeat(43);
const groupId = () => randomUUID();
const operationId = () => randomBytes(32).toString('hex');
const encrypted = (value: string) => Buffer.from(value).toString('base64');
const startTestRelay = (overrides: Parameters<typeof createRelay>[0] = {}) => createRelay({ admissionDifficultyBits: 0, ...overrides });
function waitForOpen(ws: WebSocket): Promise<void> { return new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); }); }
function waitForMessage<T>(ws: WebSocket): Promise<T> { return new Promise((resolve, reject) => { const timer = setTimeout(() => reject(new Error('Timeout')), 3000); ws.once('message', (data) => { clearTimeout(timer); resolve(JSON.parse(data.toString()) as T); }); }); }
function waitForClose(ws: WebSocket): Promise<{ code: number; reason: string }> { return new Promise((resolve, reject) => { const timer = setTimeout(() => reject(new Error('Timeout')), 3000); ws.once('close', (code, reason) => { clearTimeout(timer); resolve({ code, reason: reason.toString() }); }); }); }
function send(ws: WebSocket, message: unknown): void { ws.send(JSON.stringify(message)); }
function admissionProof(id: string, cap: string, difficulty: number): string {
    for (let nonce = 0; nonce < Number.MAX_SAFE_INTEGER; nonce += 1) {
        const candidate = nonce.toString(16);
        const digest = createHash('sha256').update(`fair-money-relay-admission-v1:${id}:${cap}:${candidate}`).digest();
        let bits = 0;
        for (const byte of digest) {
            if (byte === 0) { bits += 8; continue; }
            bits += Math.clz32(byte) - 24; break;
        }
        if (bits >= difficulty) return candidate;
    }
    throw new Error('Proof not found');
}
async function wsAddress(relay: RelayServer): Promise<string> {
    await new Promise((resolve) => setTimeout(resolve, 100));
    const address = relay.address();
    const host = address.host === '0.0.0.0' ? '127.0.0.1' : address.host;
    return `ws://${host}:${address.port}/ws/v3`;
}

describe('protocol v3 relay', () => {
    let relay: RelayServer;
    let baseUrl: string;
    let wsUrl: string;
    beforeAll(async () => {
        relay = startTestRelay({ port: 0, dbPath: join(tmpdir(), `relay-${randomUUID()}.db`), pageSize: 2 });
        await new Promise((resolve) => setTimeout(resolve, 300));
        const address = relay.address();
        const host = address.host === '0.0.0.0' ? '127.0.0.1' : address.host;
        baseUrl = `http://${host}:${address.port}`; wsUrl = `ws://${host}:${address.port}/ws/v3`;
    });
    afterAll(async () => relay.close());

    it('reports health', async () => { expect((await fetch(`${baseUrl}/api/v3/health`)).status).toBe(200); });
    it('rejects the retired health and WebSocket endpoints', async () => {
        expect((await fetch(`${baseUrl}/api/v2/health`)).status).toBe(404);
        const ws = new WebSocket(wsUrl.replace('/ws/v3', '/ws'));
        await expect(waitForOpen(ws)).rejects.toThrow('426');
    });
    it('does not expose administration when no token is configured', async () => {
        expect((await fetch(`${baseUrl}/api/v3/admin/storage`)).status).toBe(404);
    });
    it('requires proof of work before registering a new namespace', async () => {
        const difficulty = 8;
        const admissionRelay = createRelay({ port: 0, dbPath: join(tmpdir(), `relay-${randomUUID()}.db`), admissionDifficultyBits: difficulty });
        const ws = new WebSocket(await wsAddress(admissionRelay));
        await waitForOpen(ws);
        const id = groupId();
        const challenged = waitForMessage<{ code: string; groupId: string; admissionDifficulty: number }>(ws);
        send(ws, { type: 'GET_OPERATIONS', groupId: id, capability, cursor: 0 });
        expect(await challenged).toMatchObject({ code: 'ADMISSION_REQUIRED', groupId: id, admissionDifficulty: difficulty });
        const accepted = waitForMessage<{ type: string; operations: unknown[] }>(ws);
        send(ws, { type: 'GET_OPERATIONS', groupId: id, capability, cursor: 0, admissionProof: admissionProof(id, capability, difficulty) });
        expect(await accepted).toMatchObject({ type: 'OPERATIONS_RESPONSE', operations: [] });
        ws.close();
        await admissionRelay.close();
    });
    it('answers PING without group authorization', async () => {
        const ws = new WebSocket(wsUrl); await waitForOpen(ws); const response = waitForMessage<{ type: string }>(ws); send(ws, { type: 'PING' }); expect((await response).type).toBe('PONG'); ws.close();
    });
    it('rejects malformed messages and HTTP bodies without crashing the relay', async () => {
        const ws = new WebSocket(wsUrl);
        await waitForOpen(ws);
        for (const invalid of [null, [], { type: 'GET_OPERATIONS', groupId: groupId(), capability, cursor: 0, limit: 1.5 }]) {
            const response = waitForMessage<{ type: string }>(ws);
            send(ws, invalid);
            expect((await response).type).toBe('ERROR');
        }
        expect((await fetch(baseUrl + '/api/v3/health', { method: 'POST', body: 'x'.repeat(8192) })).status).toBe(413);
        const pong = waitForMessage<{ type: string }>(ws);
        send(ws, { type: 'PING' });
        expect((await pong).type).toBe('PONG');
        ws.close();
    });
    it('registers an empty group on first capability use and rejects a different capability', async () => {
        const id = groupId(); const ws = new WebSocket(wsUrl); await waitForOpen(ws);
        const registered = waitForMessage<{ type: string; operations: unknown[] }>(ws); send(ws, { type: 'GET_OPERATIONS', groupId: id, capability, cursor: 0 });
        expect((await registered).operations).toEqual([]);
        const rejected = waitForMessage<{ code: string }>(ws); send(ws, { type: 'SUBSCRIBE', groupId: id, capability: wrongCapability });
        expect((await rejected).code).toBe('UNAUTHORIZED'); ws.close();
    });
    it('publishes and broadcasts authenticated operation envelopes', async () => {
        const id = groupId(); const op = operationId(); const publisher = new WebSocket(wsUrl); const subscriber = new WebSocket(wsUrl);
        await Promise.all([waitForOpen(publisher), waitForOpen(subscriber)]);
        send(publisher, { type: 'PUBLISH_OPERATION', groupId: id, capability, operationId: op, encryptedOperation: encrypted('root') });
        await new Promise((resolve) => setTimeout(resolve, 30)); send(subscriber, { type: 'SUBSCRIBE', groupId: id, capability });
        await new Promise((resolve) => setTimeout(resolve, 30)); const incoming = waitForMessage<{ type: string; operationId: string }>(subscriber);
        send(publisher, { type: 'PUBLISH_OPERATION', groupId: id, capability, operationId: operationId(), encryptedOperation: encrypted('next') });
        expect((await incoming).type).toBe('OPERATION'); publisher.close(); subscriber.close();
    });
    it('deduplicates by operation ID and paginates by opaque cursor', async () => {
        const id = groupId(); const ws = new WebSocket(wsUrl); await waitForOpen(ws); const ids = [operationId(), operationId(), operationId()];
        for (const op of [...ids, ids[0]!]) send(ws, { type: 'PUBLISH_OPERATION', groupId: id, capability, operationId: op, encryptedOperation: encrypted(op) });
        await new Promise((resolve) => setTimeout(resolve, 80));
        const firstResponse = waitForMessage<{ operations: Array<{ cursor: number; operationId: string }>; nextCursor: number; hasMore: boolean }>(ws);
        send(ws, { type: 'GET_OPERATIONS', groupId: id, capability, cursor: 0 }); const first = await firstResponse;
        expect(first.operations).toHaveLength(2); expect(first.hasMore).toBe(true);
        const secondResponse = waitForMessage<{ operations: unknown[]; hasMore: boolean }>(ws); send(ws, { type: 'GET_OPERATIONS', groupId: id, capability, cursor: first.nextCursor });
        const second = await secondResponse; expect(second.operations).toHaveLength(1); expect(second.hasMore).toBe(false); ws.close();
    });
    it('lists IDs without ciphertext and fetches only requested operations', async () => {
        const ws = new WebSocket(wsUrl); await waitForOpen(ws);
        const id = groupId(); const first = operationId(); const second = operationId();
        for (const op of [first, second]) send(ws, { type: 'PUBLISH_OPERATION', groupId: id, capability, operationId: op, encryptedOperation: encrypted(op) });
        const inventory = waitForMessage<{ operations: Array<{ operationId: string; encryptedOperation: string }> }>(ws);
        send(ws, { type: 'GET_OPERATIONS', groupId: id, capability, cursor: 0, inventory: true });
        expect((await inventory).operations).toEqual([
            expect.objectContaining({ operationId: first, encryptedOperation: '' }),
            expect.objectContaining({ operationId: second, encryptedOperation: '' }),
        ]);
        const selected = waitForMessage<{ operations: Array<{ operationId: string; encryptedOperation: string }> }>(ws);
        send(ws, { type: 'GET_OPERATIONS', groupId: id, capability, cursor: 0, ids: [second] });
        expect((await selected).operations).toEqual([expect.objectContaining({ operationId: second, encryptedOperation: encrypted(second) })]);
        ws.close();
    });
    it('rejects reads using the wrong capability', async () => {
        const id = groupId(); const ws = new WebSocket(wsUrl); await waitForOpen(ws); send(ws, { type: 'PUBLISH_OPERATION', groupId: id, capability, operationId: operationId(), encryptedOperation: encrypted('root') });
        await new Promise((resolve) => setTimeout(resolve, 30)); const response = waitForMessage<{ code: string }>(ws); send(ws, { type: 'GET_OPERATIONS', groupId: id, capability: wrongCapability, cursor: 0 }); expect((await response).code).toBe('UNAUTHORIZED'); ws.close();
    });
    it('atomically consumes a disposable namespace and rejects replay', async () => {
        const id = groupId(); const ws = new WebSocket(wsUrl); await waitForOpen(ws); const op = operationId();
        send(ws, { type: 'PUBLISH_DISPOSABLE', groupId: id, capability, operationId: op, encryptedOperation: encrypted('transfer') });
        await new Promise((resolve) => setTimeout(resolve, 30));
        const rejected = waitForMessage<{ code: string }>(ws); send(ws, { type: 'CONSUME_OPERATIONS', groupId: id, capability: wrongCapability });
        expect((await rejected).code).toBe('UNAUTHORIZED');
        const consumed = waitForMessage<{ type: string; operations: Array<{ operationId: string }> }>(ws); send(ws, { type: 'CONSUME_OPERATIONS', groupId: id, capability });
        expect(await consumed).toMatchObject({ type: 'OPERATIONS_CONSUMED', operations: [{ operationId: op }] });
        const replay = waitForMessage<{ code: string }>(ws); send(ws, { type: 'CONSUME_OPERATIONS', groupId: id, capability });
        expect((await replay).code).toBe('UNAUTHORIZED'); ws.close();
    });
    it('never consumes a normal group namespace', async () => {
        const id = groupId(); const ws = new WebSocket(wsUrl); await waitForOpen(ws);
        send(ws, { type: 'PUBLISH_OPERATION', groupId: id, capability, operationId: operationId(), encryptedOperation: encrypted('group') });
        await new Promise((resolve) => setTimeout(resolve, 30));
        const converted = waitForMessage<{ code: string }>(ws);
        send(ws, { type: 'PUBLISH_DISPOSABLE', groupId: id, capability, operationId: operationId(), encryptedOperation: encrypted('malicious') });
        expect((await converted).code).toBe('UNAUTHORIZED');
        const response = waitForMessage<{ code: string }>(ws); send(ws, { type: 'CONSUME_OPERATIONS', groupId: id, capability });
        expect((await response).code).toBe('UNAUTHORIZED'); ws.close();
    });
    it('enforces the configured connection limit per client IP', async () => {
        const limited = startTestRelay({
            port: 0,
            dbPath: join(tmpdir(), `relay-${randomUUID()}.db`),
            maxConnectionsPerIp: 1,
        });
        await new Promise((resolve) => setTimeout(resolve, 100));
        const address = limited.address();
        const host = address.host === '0.0.0.0' ? '127.0.0.1' : address.host;
        const first = new WebSocket(`ws://${host}:${address.port}/ws/v3`);
        await waitForOpen(first);
        const second = new WebSocket(`ws://${host}:${address.port}/ws/v3`);
        await expect(waitForOpen(second)).rejects.toThrow('503');
        first.close();
        await limited.close();
    });
    it('keeps capacity available for other sources and expires idle sockets even with PINGs', async () => {
        const limited = startTestRelay({ port: 0, dbPath: ':memory:', trustProxy: true, wsIdleTimeoutMs: 200 });
        const url = await wsAddress(limited);
        const sockets: WebSocket[] = [];
        try {
            expect(limited.config.maxConnectionsPerIp).toBe(10);
            expect(limited.config.maxConnections).toBe(1024);
            for (let source = 1; source <= 3; source++) {
                const connections = Array.from({ length: 10 }, () => new WebSocket(url, { headers: { 'x-forwarded-for': `192.0.2.${source}` } }));
                sockets.push(...connections);
                await Promise.all(connections.map(waitForOpen));
                const rejected = new WebSocket(url, { headers: { 'x-forwarded-for': `192.0.2.${source}` } });
                await expect(waitForOpen(rejected)).rejects.toThrow('503');
            }
            const legitimate = new WebSocket(url, { headers: { 'x-forwarded-for': '192.0.2.100' } });
            sockets.push(legitimate);
            await waitForOpen(legitimate);
            const closed = waitForClose(legitimate);
            send(legitimate, { type: 'PING' });
            expect(await closed).toMatchObject({ code: 1006 });
        } finally {
            for (const socket of sockets) socket.terminate();
            await limited.close();
        }
    });
    it('accepts idempotent republication after a group reaches its quota', async () => {
        const quotaRelay = startTestRelay({
            port: 0,
            dbPath: join(tmpdir(), `relay-${randomUUID()}.db`),
            maxOperationsPerGroup: 1,
        });
        await new Promise((resolve) => setTimeout(resolve, 100));
        const address = quotaRelay.address();
        const host = address.host === '0.0.0.0' ? '127.0.0.1' : address.host;
        const ws = new WebSocket(`ws://${host}:${address.port}/ws/v3`);
        await waitForOpen(ws);
        const id = groupId();
        const op = operationId();
        send(ws, { type: 'PUBLISH_OPERATION', groupId: id, capability, operationId: op, encryptedOperation: encrypted('root') });
        await new Promise((resolve) => setTimeout(resolve, 30));
        send(ws, { type: 'PUBLISH_OPERATION', groupId: id, capability, operationId: op, encryptedOperation: encrypted('root') });
        await new Promise((resolve) => setTimeout(resolve, 30));
        const response = waitForMessage<{ operations: unknown[] }>(ws);
        send(ws, { type: 'GET_OPERATIONS', groupId: id, capability, cursor: 0 });
        expect((await response).operations).toHaveLength(1);
        ws.close();
        await quotaRelay.close();
    });
    it('bounds stored ciphertext per group and across the relay', async () => {
        const quotaRelay = startTestRelay({
            port: 0,
            dbPath: join(tmpdir(), `relay-${randomUUID()}.db`),
            maxGroupStorageBytes: 5,
            maxTotalStorageBytes: 8,
        });
        const ws = new WebSocket(await wsAddress(quotaRelay));
        await waitForOpen(ws);
        const firstGroup = groupId();
        send(ws, { type: 'PUBLISH_OPERATION', groupId: firstGroup, capability, operationId: operationId(), encryptedOperation: encrypted('1234') });
        await new Promise((resolve) => setTimeout(resolve, 30));
        const groupFull = waitForMessage<{ code: string }>(ws);
        send(ws, { type: 'PUBLISH_OPERATION', groupId: firstGroup, capability, operationId: operationId(), encryptedOperation: encrypted('12') });
        expect((await groupFull).code).toBe('GROUP_STORAGE_FULL');

        const secondGroup = groupId();
        send(ws, { type: 'PUBLISH_OPERATION', groupId: secondGroup, capability, operationId: operationId(), encryptedOperation: encrypted('1234') });
        await new Promise((resolve) => setTimeout(resolve, 30));
        const relayFull = waitForMessage<{ code: string }>(ws);
        send(ws, { type: 'PUBLISH_OPERATION', groupId: secondGroup, capability, operationId: operationId(), encryptedOperation: encrypted('1') });
        expect((await relayFull).code).toBe('RELAY_STORAGE_FULL');
        ws.close();
        await quotaRelay.close();
    });
    it('bounds the number of attacker-created namespaces', async () => {
        const quotaRelay = startTestRelay({
            port: 0,
            dbPath: join(tmpdir(), `relay-${randomUUID()}.db`),
            maxNamespaces: 1,
        });
        const ws = new WebSocket(await wsAddress(quotaRelay));
        await waitForOpen(ws);
        const registered = waitForMessage<{ type: string }>(ws);
        send(ws, { type: 'GET_OPERATIONS', groupId: groupId(), capability, cursor: 0 });
        expect((await registered).type).toBe('OPERATIONS_RESPONSE');
        const full = waitForMessage<{ code: string }>(ws);
        send(ws, { type: 'GET_OPERATIONS', groupId: groupId(), capability, cursor: 0 });
        expect((await full).code).toBe('RELAY_FULL');
        ws.close();
        await quotaRelay.close();
    });
    it('shares namespace creation limits across connections from one IP', async () => {
        const quotaRelay = startTestRelay({
            port: 0,
            dbPath: join(tmpdir(), `relay-${randomUUID()}.db`),
            maxNamespaceCreationsPerIpPerMinute: 1,
        });
        const url = await wsAddress(quotaRelay);
        const first = new WebSocket(url);
        const second = new WebSocket(url);
        await Promise.all([waitForOpen(first), waitForOpen(second)]);
        const registered = waitForMessage<{ type: string }>(first);
        send(first, { type: 'GET_OPERATIONS', groupId: groupId(), capability, cursor: 0 });
        expect((await registered).type).toBe('OPERATIONS_RESPONSE');
        const limited = waitForMessage<{ code: string }>(second);
        send(second, { type: 'GET_OPERATIONS', groupId: groupId(), capability, cursor: 0 });
        expect((await limited).code).toBe('RATE_LIMITED');
        first.close(); second.close();
        await quotaRelay.close();
    });
    it('reports opaque usage and deletes a namespace through authenticated administration', async () => {
        const adminToken = 'relay-admin-token-that-is-at-least-32-characters';
        const adminRelay = startTestRelay({
            port: 0,
            dbPath: join(tmpdir(), `relay-${randomUUID()}.db`),
            adminToken,
        });
        const url = await wsAddress(adminRelay);
        const ws = new WebSocket(url);
        await waitForOpen(ws);
        const id = groupId();
        send(ws, { type: 'PUBLISH_OPERATION', groupId: id, capability, operationId: operationId(), encryptedOperation: encrypted('opaque') });
        await new Promise((resolve) => setTimeout(resolve, 30));
        const address = adminRelay.address();
        const host = address.host === '0.0.0.0' ? '127.0.0.1' : address.host;
        const adminUrl = `http://${host}:${address.port}/api/v3/admin`;
        expect((await fetch(`${adminUrl}/storage`)).status).toBe(401);
        const headers = { authorization: `Bearer ${adminToken}` };
        const usageResponse = await fetch(`${adminUrl}/storage`, { headers });
        expect(usageResponse.status).toBe(200);
        expect(await usageResponse.json()).toMatchObject({
            storedBytes: 6,
            operationCount: 1,
            namespaceCount: 1,
            namespaces: [{ groupId: id, storedBytes: 6, operationCount: 1 }],
        });
        expect((await fetch(`${adminUrl}/namespaces/${id}`, { method: 'DELETE', headers })).status).toBe(204);
        const afterDelete = await fetch(`${adminUrl}/storage`, { headers });
        expect(await afterDelete.json()).toMatchObject({ storedBytes: 0, operationCount: 0, namespaceCount: 0 });
        const blocked = waitForMessage<{ code: string }>(ws);
        send(ws, { type: 'PUBLISH_OPERATION', groupId: id, capability, operationId: operationId(), encryptedOperation: encrypted('again') });
        expect((await blocked).code).toBe('NAMESPACE_BLOCKED');
        ws.close();
        await adminRelay.close();
    });
    it('recovers an empty replacement relay from one member durable operation set', async () => {
        const id = groupId();
        const localOperations = ['root', 'expense-a', 'expense-b'].map((value) => ({
            operationId: operationId(),
            encryptedOperation: encrypted(value),
        }));
        const original = startTestRelay({ port: 0, dbPath: join(tmpdir(), `relay-${randomUUID()}.db`) });
        const originalMember = new WebSocket(await wsAddress(original));
        await waitForOpen(originalMember);
        for (const operation of localOperations) {
            send(originalMember, { type: 'PUBLISH_OPERATION', groupId: id, capability, ...operation });
        }
        await new Promise((resolve) => setTimeout(resolve, 50));
        const originalClosed = waitForClose(originalMember);
        originalMember.close();
        await originalClosed;
        await original.close();

        const replacement = startTestRelay({ port: 0, dbPath: join(tmpdir(), `relay-${randomUUID()}.db`) });
        const replacementUrl = await wsAddress(replacement);
        const seedingMember = new WebSocket(replacementUrl);
        const recoveringMember = new WebSocket(replacementUrl);
        await Promise.all([waitForOpen(seedingMember), waitForOpen(recoveringMember)]);
        for (const operation of localOperations) {
            send(seedingMember, { type: 'PUBLISH_OPERATION', groupId: id, capability, ...operation });
        }
        await new Promise((resolve) => setTimeout(resolve, 50));
        const response = waitForMessage<{ operations: Array<{ operationId: string }> }>(recoveringMember);
        send(recoveringMember, { type: 'GET_OPERATIONS', groupId: id, capability, cursor: 0 });

        expect((await response).operations.map(({ operationId: value }) => value)).toEqual(
            localOperations.map(({ operationId: value }) => value),
        );
        const seedingClosed = waitForClose(seedingMember);
        const recoveringClosed = waitForClose(recoveringMember);
        seedingMember.close();
        recoveringMember.close();
        await Promise.all([seedingClosed, recoveringClosed]);
        await replacement.close();
    });
});
