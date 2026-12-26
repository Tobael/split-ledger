import type { GroupId } from '../types.js';
import { relayNamespaceId, type GroupAccessV3 } from '../protocol-v3/storage.js';
import { createRecordCipher } from './group-cipher.js';
import { RelayTransport } from './relay-transport.js';
import type { Transport, TransportEntry } from './transport.js';

function decodeBase64(value: string): Uint8Array {
    const binary = atob(value.replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}
function encodeBase64(value: Uint8Array): string {
    const chunks: string[] = [];
    for (let offset = 0; offset < value.length; offset += 32768) {
        chunks.push(String.fromCharCode(...value.subarray(offset, offset + 32768)));
    }
    return btoa(chunks.join(''));
}
export function createRelayForAccess(access: GroupAccessV3): Transport {
    const url = new URL(access.relayUrl);
    if (url.protocol === 'https:') url.protocol = 'wss:';
    if (url.protocol === 'http:') url.protocol = 'ws:';
    return new RelayTransport({ url: url.toString(), groupCapabilities: { [relayNamespaceId(access)]: access.relayGroupCapability } });
}

/** Fetch, validate/merge, republish the durable set, then perform a read barrier. */
export async function exchangeEncryptedSet<T>(options: {
    access: GroupAccessV3;
    transport?: Transport;
    parse: (value: unknown, operationId: string) => T;
    local: () => Promise<readonly T[]>;
    known?: () => Promise<readonly T[]>;
    id: (record: T) => string;
    accept: (records: T[]) => Promise<void>;
}): Promise<void> {
    const { access } = options;
    const transport = options.transport ?? createRelayForAccess(access);
    const groupId = relayNamespaceId(access) as GroupId;
    const cipher = createRecordCipher(access);
    const decode = (entries: TransportEntry[]) => {
        const records: T[] = [];
        for (const entry of entries) {
            try {
                records.push(options.parse(
                    JSON.parse(new TextDecoder().decode(cipher.decrypt(decodeBase64(entry.encryptedOperation), entry.operationId))),
                    entry.operationId,
                ));
            } catch {
                // An untrusted relay may supply malformed or unauthentic records.
            }
        }
        return records;
    };
    const envelope = (record: T): TransportEntry => ({
        operationId: options.id(record),
        encryptedOperation: encodeBase64(cipher.encrypt(new TextEncoder().encode(JSON.stringify(record)), options.id(record))),
    });
    async function publish(records: readonly T[]): Promise<void> {
        // Encrypt only a bounded part of the retained history at a time.
        for (let offset = 0; offset < records.length; offset += 32) {
            const batch = records.slice(offset, offset + 32).map(envelope);
            await transport.publishEntries(groupId, batch);
        }
    }
    try {
        await transport.connect(groupId);
        const known = await (options.known ?? options.local)();
        const knownIds = new Set(known.map(options.id));
        const remoteIds = new Set(await transport.getOperationIds(groupId));
        const received = decode(await transport.getOperationsByIds(groupId, [...remoteIds].filter(id => !knownIds.has(id))));
        await options.accept(received);
        const missing = (await options.local()).filter(record => !remoteIds.has(options.id(record)));
        await publish(missing);
        if (missing.length) {
            const barrier = new Set(await transport.getOperationIds(groupId));
            if (missing.some(record => !barrier.has(options.id(record)))) throw new Error('Relay did not retain published records');
            const acceptedIds = new Set((await (options.known ?? options.local)()).map(options.id));
            await options.accept(decode(await transport.getOperationsByIds(groupId, [...barrier].filter(id => !acceptedIds.has(id)))));
        }
    } finally {
        await transport.disconnectAll();
    }
}
