import { z } from 'zod';
// =============================================================================
// Fair Money — Relay Transport (WebSocket Client)
// =============================================================================
//
// Client-side WebSocket transport connecting to the relay server.
// Handles reconnection, message parsing, PING/PONG keepalive.
//

import type { GroupId } from '../types.js';
import type {
    Transport,
    TransportEntry,
    OnEntryHandler,
    OnConnectionStateHandler,
} from './transport.js';
import { solveRelayAdmissionProof } from './admission-proof.js';

// ─── Server Message Types (matching ws-handler.ts) ───

interface ServerNewEntry {
    type: 'OPERATION';
    groupId: string;
    operationId: string;
    encryptedOperation: string;
}

interface ServerEntriesResponse {
    type: 'OPERATIONS_RESPONSE';
    groupId: string;
    operations: Array<{ cursor: number; operationId: string; encryptedOperation: string }>;
    nextCursor: number;
    hasMore: boolean;
}

interface ServerOperationsConsumed {
    type: 'OPERATIONS_CONSUMED';
    groupId: string;
    operations: Array<{ operationId: string; encryptedOperation: string }>;
}

interface ServerPong {
    type: 'PONG';
}

interface ServerError {
    type: 'ERROR';
    code: string;
    message: string;
    groupId?: string;
    operationId?: string;
    retryAfterMs?: number;
    admissionDifficulty?: number;
}

type ServerMessage = ServerNewEntry | ServerEntriesResponse | ServerOperationsConsumed | ServerPong | ServerError;

const operationIdSchema = z.string().regex(/^[0-9a-f]{64}$/);
const envelopeSchema = z.object({ operationId: operationIdSchema, encryptedOperation: z.string().min(1).max(128 * 1024) });
const groupIdSchema = z.string().uuid();
const serverMessageSchema = z.discriminatedUnion('type', [
    envelopeSchema.extend({ type: z.literal('OPERATION'), groupId: groupIdSchema }),
    z.object({ type: z.literal('OPERATIONS_RESPONSE'), groupId: groupIdSchema,
        operations: z.array(envelopeSchema.extend({ encryptedOperation: z.string().max(128 * 1024), cursor: z.number().int().nonnegative().safe() })).max(500),
        nextCursor: z.number().int().nonnegative().safe(), hasMore: z.boolean() }),
    z.object({ type: z.literal('OPERATIONS_CONSUMED'), groupId: groupIdSchema, operations: z.array(envelopeSchema).max(1) }),
    z.object({ type: z.literal('PONG') }),
    z.object({ type: z.literal('ERROR'), code: z.string().max(100), message: z.string().max(1000),
        groupId: groupIdSchema.optional(), operationId: operationIdSchema.optional(),
        retryAfterMs: z.number().int().positive().max(60_000).optional(), admissionDifficulty: z.number().int().min(0).max(32).optional() }),
]);

class RelayRateLimitError extends Error {
    constructor(readonly retryAfterMs: number) { super('Relay rate limit reached'); }
}

// ─── Pending Request Tracker ───

interface PendingRequest<T> {
    resolve: (value: T) => void;
    reject: (error: Error) => void;
    timeout: ReturnType<typeof setTimeout>;
}

interface RelayPage {
    entries: TransportEntry[];
    nextCursor: number;
    hasMore: boolean;
}

// ─── RelayTransport ───

export interface RelayTransportOptions {
    url: string;
    groupCapabilities?: Record<string, string>;
    reconnectIntervalMs?: number;
    pingIntervalMs?: number;
    requestTimeoutMs?: number;
}

export class RelayTransport implements Transport {
    private ws: WebSocket | null = null;
    private readonly url: string;
    private readonly reconnectIntervalMs: number;
    private readonly pingIntervalMs: number;
    private readonly requestTimeoutMs: number;
    private readonly groupCapabilities = new Map<string, string>();
    private readonly admissionProofs = new Map<string, string>();
    private readonly admissionControllers = new Map<string, AbortController>();
    private readonly admissionSolves = new Map<string, Promise<string>>();
    private readonly pendingAdmissionMessages = new Map<string, Record<string, unknown>>();

    private readonly publishRetryAt = new Map<string, number>();
    private entryHandlers: OnEntryHandler[] = [];
    private connectionStateHandlers: OnConnectionStateHandler[] = [];
    private connectedGroups = new Set<GroupId>();
    private _connected = false;
    private connectionAttempt: Promise<void> | null = null;
    private cancelConnection: (() => void) | null = null;

    private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    private pingTimer: ReturnType<typeof setInterval> | null = null;

    // Pending request/response tracking
    private pendingGetEntries = new Map<string, PendingRequest<RelayPage>>();
    private pendingConsumeEntries = new Map<string, PendingRequest<TransportEntry[]>>();

    constructor(options: RelayTransportOptions) {
        this.url = options.url;
        this.reconnectIntervalMs = options.reconnectIntervalMs ?? 5000;
        this.pingIntervalMs = options.pingIntervalMs ?? 30000;
        this.requestTimeoutMs = options.requestTimeoutMs ?? 10000;
        for (const [groupId, capability] of Object.entries(options.groupCapabilities ?? {})) {
            this.groupCapabilities.set(groupId, capability);
        }
    }

    get connected(): boolean {
        return this._connected;
    }

    getConnectedGroups(): GroupId[] {
        return Array.from(this.connectedGroups);
    }

    setGroupCapability(groupId: GroupId, capability: string): void {
        if (this.groupCapabilities.get(groupId) !== capability) {
            this.admissionProofs.delete(groupId);
            this.admissionSolves.delete(groupId);
            this.pendingAdmissionMessages.delete(groupId);
        }
        this.groupCapabilities.set(groupId, capability);
    }

    private capability(groupId: GroupId): string {
        const capability = this.groupCapabilities.get(groupId);
        if (!capability) throw new Error(`Missing relay group capability for ${groupId}`);
        return capability;
    }

    // ─── Connection Management ───

    async connect(groupId: GroupId): Promise<void> {
        this.capability(groupId);
        this.connectedGroups.add(groupId);

        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
            await this.ensureConnection(groupId);
        } else {
            // Already connected, just subscribe to the new group
            this.send({
                type: 'SUBSCRIBE',
                groupId,
                capability: this.capability(groupId),
            });
        }
    }

    async disconnect(groupId: GroupId): Promise<void> {
        this.connectedGroups.delete(groupId);
    }

    async disconnectAll(): Promise<void> {
        this.connectedGroups.clear();
        this.publishRetryAt.clear();
        this.cleanup();
        if (this.ws) {
            this.ws.close(1000, 'Client disconnect');
            this.ws = null;
        }
        this._connected = false;
    }

    // ─── Entry Operations ───

    async publishEntry(groupId: GroupId, entry: TransportEntry): Promise<void> {
        const deadline = Date.now() + this.requestTimeoutMs;
        while ((this.ws?.bufferedAmount ?? 0) > 1024 * 1024) {
            if (Date.now() > deadline) throw new Error('Relay upload backpressure timeout');
            await new Promise<void>(resolve => setTimeout(resolve, 10));
        }
        this.send({
            type: 'PUBLISH_OPERATION',
            groupId,
            capability: this.capability(groupId),
            operationId: entry.operationId,
            encryptedOperation: entry.encryptedOperation,
        });
    }

    async publishEntries(groupId: GroupId, entries: readonly TransportEntry[]): Promise<void> {
        for (let offset = 0; offset < entries.length; offset += 32) {
            await this.publishBatch(groupId, entries.slice(offset, offset + 32));
        }
    }

    private async publishBatch(groupId: GroupId, entries: readonly TransportEntry[]): Promise<void> {
        let pending = [...entries];
        for (let attempt = 0; pending.length; attempt++) {
            if (attempt > 3) throw new Error('Relay upload rate limit persisted');
            const retryAt = this.publishRetryAt.get(groupId) ?? 0;
            if (retryAt > Date.now()) await this.waitForRateLimit(groupId, retryAt - Date.now());
            this.publishRetryAt.delete(groupId);
            for (const entry of pending) await this.publishEntry(groupId, entry);
            const ids = pending.map(entry => entry.operationId);
            const retained = new Set((await this.readPages(groupId, { inventory: true, ids })).map(entry => entry.operationId));
            pending = pending.filter(entry => !retained.has(entry.operationId));
            if (pending.length && !this.publishRetryAt.has(groupId)) throw new Error('Relay did not retain published records');
        }
    }

    private async waitForRateLimit(groupId: GroupId, delay: number): Promise<void> {
        await new Promise<void>(resolve => setTimeout(resolve, delay + 50));
        if (!this.connectedGroups.has(groupId)) throw new Error('Relay is disconnected');
        if (!this.connected) await this.ensureConnection(groupId);
    }

    async publishDisposableEntry(groupId: GroupId, entry: TransportEntry): Promise<void> {
        this.send({
            type: 'PUBLISH_DISPOSABLE',
            groupId,
            capability: this.capability(groupId),
            operationId: entry.operationId,
            encryptedOperation: entry.encryptedOperation,
        });
    }

    async getOperations(groupId: GroupId): Promise<TransportEntry[]> {
        return this.readPages(groupId);
    }

    async getOperationIds(groupId: GroupId): Promise<string[]> {
        const entries = await this.readPages(groupId, { inventory: true });
        return entries.map(entry => entry.operationId);
    }

    async getOperationsByIds(groupId: GroupId, ids: readonly string[]): Promise<TransportEntry[]> {
        const entries: TransportEntry[] = [];
        let bytes = 0;
        const deadline = Date.now() + 120_000;
        for (let offset = 0; offset < ids.length; offset += 32) {
            if (Date.now() > deadline) throw new Error('Relay download timed out');
            const batch = ids.slice(offset, offset + 32);
            const received = await this.readPages(groupId, { ids: batch });
            if (received.some(entry => !batch.includes(entry.operationId)) || received.length > batch.length) throw new Error('Relay returned unrequested records');
            bytes += received.reduce((total, entry) => total + entry.encryptedOperation.length, 0);
            if (bytes > 96 * 1024 * 1024) throw new Error('Relay download limit exceeded');
            entries.push(...received);
        }
        return entries;
    }

    private async readPages(groupId: GroupId, selection?: { inventory?: boolean; ids?: string[] }): Promise<TransportEntry[]> {
        const entries: TransportEntry[] = [];
        let cursor = 0;
        let pages = 0;
        let bytes = 0;
        const deadline = Date.now() + 120_000;
        do {
            if (++pages > 10_000 || Date.now() > deadline) throw new Error('Relay pagination limit exceeded');
            let page: RelayPage;
            for (let attempt = 0; ; attempt++) {
                try { page = await this.requestPage(groupId, cursor, selection); break; }
                catch (error) {
                    if (!(error instanceof RelayRateLimitError) || attempt >= 2) throw error;
                    await this.waitForRateLimit(groupId, error.retryAfterMs);
                }
            }
            if (selection?.inventory && page.entries.some(entry => entry.encryptedOperation)) throw new Error('Relay requires an update for inventory synchronization');
            if (!selection?.inventory && page.entries.some(entry => !entry.encryptedOperation)) throw new Error('Missing relay ciphertext');
            bytes += page.entries.reduce((total, entry) => total + entry.encryptedOperation.length, 0);
            if (bytes > 96 * 1024 * 1024) throw new Error('Relay download limit exceeded');
            entries.push(...page.entries);
            if (page.hasMore && page.nextCursor <= cursor) throw new Error('Relay pagination did not advance');
            cursor = page.nextCursor;
            if (!page.hasMore) break;
        } while (true);
        return entries;
    }

    consumeEntries(groupId: GroupId): Promise<TransportEntry[]> {
        return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
                this.pendingConsumeEntries.delete(groupId);
                reject(new Error('Timeout waiting for OPERATIONS_CONSUMED'));
            }, this.requestTimeoutMs);
            this.pendingConsumeEntries.set(groupId, { resolve, reject, timeout });
            this.send({ type: 'CONSUME_OPERATIONS', groupId, capability: this.capability(groupId) });
        });
    }

    private requestPage(groupId: GroupId, cursor: number, selection?: { inventory?: boolean; ids?: string[] }): Promise<RelayPage> {
        return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
                this.pendingGetEntries.delete(groupId);
                reject(new Error('Timeout waiting for ENTRIES_RESPONSE'));
            }, this.requestTimeoutMs);

            this.pendingGetEntries.set(groupId, { resolve, reject, timeout });

            this.send({
                type: 'GET_OPERATIONS',
                groupId,
                capability: this.capability(groupId),
                cursor,
                ...selection,
            });
        });
    }

    // ─── Event Handlers ───

    onEntry(handler: OnEntryHandler): void {
        this.entryHandlers.push(handler);
    }

    onConnectionState(handler: OnConnectionStateHandler): void {
        this.connectionStateHandlers.push(handler);
    }

    // ─── Internal ───

    private async ensureConnection(_groupId: GroupId): Promise<void> {
        if (this.connectionAttempt) return this.connectionAttempt;
        const attempt = new Promise<void>((resolve, reject) => {
            let socket: WebSocket;
            try { socket = new WebSocket(this.url); }
            catch (error) { reject(error); return; }
            this.ws = socket;
            let settled = false;
            const finish = (error?: Error) => {
                if (settled) return;
                settled = true;
                clearTimeout(timeout);
                this.cancelConnection = null;
                if (error) reject(error);
                else resolve();
            };
            const timeout = setTimeout(() => {
                finish(new Error('Timeout connecting to relay'));
                socket.close();
            }, this.requestTimeoutMs);
            this.cancelConnection = () => finish(new Error('Connection closed'));
            socket.addEventListener('open', () => {
                if (settled || this.ws !== socket) return;
                this._connected = true;
                this.emitConnectionState('connected');
                this.startPingInterval();
                this.subscribeToAllGroups();
                finish();
            }, { once: true });
            socket.addEventListener('error', () => {
                if (this.ws === socket && !this._connected) finish(new Error('WebSocket connection failed'));
            }, { once: true });
            socket.addEventListener('message', (event) => {
                if (this.ws === socket) this.handleMessage(event.data as string);
            });
            socket.addEventListener('close', () => {
                if (this.ws !== socket) return;
                finish(new Error('Connection closed'));
                this._connected = false;
                this.cleanup();
                this.emitConnectionState('disconnected');
                this.scheduleReconnect();
            });
        });
        this.connectionAttempt = attempt.finally(() => { this.connectionAttempt = null; });
        return this.connectionAttempt;
    }

    private subscribeToAllGroups(): void {
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

        for (const groupId of this.connectedGroups) {
            this.send({
                type: 'SUBSCRIBE',
                groupId,
                capability: this.capability(groupId),
            });
        }
    }

    private handleMessage(raw: string): void {
        let msg: ServerMessage;
        if (typeof raw !== 'string' || raw.length > 2 * 1024 * 1024) { this.ws?.close(); return; }
        try {
            msg = serverMessageSchema.parse(JSON.parse(raw));
        } catch {
            console.warn('[RelayTransport] Rejected malformed server message');
            return;
        }

        switch (msg.type) {
            case 'PONG':
                // keepalive acknowledged
                break;

            case 'OPERATION': {
                const entry: TransportEntry = {
                    operationId: msg.operationId,
                    encryptedOperation: msg.encryptedOperation,
                };
                for (const handler of this.entryHandlers) {
                    handler(msg.groupId as GroupId, entry);
                }
                break;
            }

            case 'OPERATIONS_RESPONSE': {
                const pending = this.pendingGetEntries.get(msg.groupId);
                if (pending) {
                    clearTimeout(pending.timeout);
                    this.pendingGetEntries.delete(msg.groupId);
                    pending.resolve({
                        entries: msg.operations.map((operation) => ({
                            operationId: operation.operationId,
                            encryptedOperation: operation.encryptedOperation,
                            cursor: operation.cursor,
                        })),
                        nextCursor: msg.nextCursor,
                        hasMore: msg.hasMore,
                    });
                }
                break;
            }

            case 'OPERATIONS_CONSUMED': {
                const pending = this.pendingConsumeEntries.get(msg.groupId);
                if (pending) {
                    clearTimeout(pending.timeout);
                    this.pendingConsumeEntries.delete(msg.groupId);
                    pending.resolve(msg.operations);
                }
                break;
            }

            case 'ERROR':
                if (msg.code === 'ADMISSION_REQUIRED' && msg.groupId && msg.admissionDifficulty !== undefined) {
                    void this.handleAdmissionRequired(msg.groupId as GroupId, msg.admissionDifficulty);
                    break;
                }
                // A publish error may arrive while its retention read is pending.
                // Keep it separate from that read so already stored records survive retries.
                if (msg.code === 'RATE_LIMITED' && (msg.operationId || msg.message === 'Publish rate exceeded')) {
                    const group = msg.groupId ?? (this.connectedGroups.size === 1 ? this.connectedGroups.values().next().value : undefined);
                    if (group) this.publishRetryAt.set(group, Date.now() + (msg.retryAfterMs ?? 60_000));
                    break;
                }
                if (msg.groupId) {
                    const pending = this.pendingGetEntries.get(msg.groupId);
                    if (pending) {
                        clearTimeout(pending.timeout);
                        this.pendingGetEntries.delete(msg.groupId);
                        pending.reject(msg.code === 'RATE_LIMITED' && msg.retryAfterMs
                            ? new RelayRateLimitError(msg.retryAfterMs) : new Error(`Relay rejected request: ${msg.code}`));
                    }
                    const consume = this.pendingConsumeEntries.get(msg.groupId);
                    if (consume) {
                        clearTimeout(consume.timeout);
                        this.pendingConsumeEntries.delete(msg.groupId);
                        consume.reject(new Error(`Relay rejected request: ${msg.code}`));
                    }
                }
                break;
        }
    }

    private async handleAdmissionRequired(groupId: GroupId, difficulty: number): Promise<void> {
        // SUBSCRIBE and the initial read may both be challenged before the
        // namespace exists. Replay the latest request only once, including
        // when a second challenge arrives after the proof is computed.
        if (this.admissionProofs.has(groupId) || this.admissionSolves.has(groupId)) return;
        if (!this.pendingAdmissionMessages.has(groupId) || difficulty > 20) return;
        const socket = this.ws;
        const controller = new AbortController();
        this.admissionControllers.set(groupId, controller);
        const solve = solveRelayAdmissionProof(groupId, this.capability(groupId), difficulty, controller.signal);
        this.admissionSolves.set(groupId, solve);
        try {
            const proof = await solve;
            if (this.ws !== socket || this.admissionSolves.get(groupId) !== solve) return;
            this.admissionProofs.set(groupId, proof);
            const pending = this.pendingAdmissionMessages.get(groupId);
            if (pending) this.send(pending);
        } catch {
            if (!controller.signal.aborted && this.ws === socket) this.ws?.close();
        } finally {
            if (this.admissionSolves.get(groupId) === solve) {
                this.admissionSolves.delete(groupId);
                this.admissionControllers.delete(groupId);
            }
            this.admissionControllers.get(groupId)?.abort();
            this.admissionControllers.delete(groupId);
        }
    }

    private send(msg: unknown): void {
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) throw new Error('Relay is disconnected');
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            if (typeof msg === 'object' && msg !== null && 'groupId' in msg && typeof msg.groupId === 'string') {
                const groupId = msg.groupId;
                this.pendingAdmissionMessages.set(groupId, msg as Record<string, unknown>);
                const admissionProof = this.admissionProofs.get(groupId);
                this.ws.send(JSON.stringify(admissionProof ? { ...msg, admissionProof } : msg));
                return;
            }
            this.ws.send(JSON.stringify(msg));
        }
    }

    private startPingInterval(): void {
        this.stopPingInterval();
        this.pingTimer = setInterval(() => {
            this.send({ type: 'PING' });
        }, this.pingIntervalMs);
    }

    private stopPingInterval(): void {
        if (this.pingTimer) {
            clearInterval(this.pingTimer);
            this.pingTimer = null;
        }
    }

    private scheduleReconnect(): void {
        if (this.connectedGroups.size === 0) return;
        if (this.reconnectTimer) return;

        this.emitConnectionState('reconnecting');
        this.reconnectTimer = setTimeout(async () => {
            this.reconnectTimer = null;
            const firstGroup = this.connectedGroups.values().next().value;
            if (firstGroup) {
                try {
                    await this.ensureConnection(firstGroup);
                } catch {
                    this.scheduleReconnect();
                }
            }
        }, this.reconnectIntervalMs);
    }

    private cleanup(): void {
        this.cancelConnection?.();
        for (const controller of this.admissionControllers.values()) controller.abort();
        this.admissionControllers.clear();
        this.admissionProofs.clear();
        this.admissionSolves.clear();
        this.pendingAdmissionMessages.clear();
        this.stopPingInterval();
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }
        // Reject all pending requests
        for (const [, pending] of this.pendingGetEntries) {
            clearTimeout(pending.timeout);
            pending.reject(new Error('Connection closed'));
        }
        this.pendingGetEntries.clear();
        for (const [, pending] of this.pendingConsumeEntries) {
            clearTimeout(pending.timeout);
            pending.reject(new Error('Connection closed'));
        }
        this.pendingConsumeEntries.clear();
    }

    private emitConnectionState(state: 'connected' | 'disconnected' | 'reconnecting'): void {
        for (const handler of this.connectionStateHandlers) {
            handler(state);
        }
    }
}
