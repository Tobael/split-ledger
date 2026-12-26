import { relayNamespaceId, type GroupAccessV3, type GroupId, type Transport, type TransportEntry } from '@fair-money/core';

/** Test transport stores exactly the opaque envelopes used by the production relay. */
export class EncryptedRelay {
    readonly namespaces = new Map<string, Map<string, TransportEntry>>();
    readonly capabilities = new Map<string, string>();
    readonly unavailable = new Set<string>();
    readonly discardWrites = new Set<string>();
    transport = (access: GroupAccessV3): Transport => {
        let connected = false;
        const namespaceId = relayNamespaceId(access);
        const assertAccess = () => {
            if (!connected || this.unavailable.has(namespaceId)) throw new Error('Relay unavailable');
            const previous = this.capabilities.get(namespaceId);
            if (previous && previous !== access.relayGroupCapability) throw new Error('Invalid capability');
            this.capabilities.set(namespaceId, access.relayGroupCapability);
        };
        const publish = async (_groupId: GroupId, record: TransportEntry) => {
            assertAccess();
            if (this.discardWrites.has(namespaceId)) return;
            const namespace = this.namespaces.get(namespaceId) ?? new Map<string, TransportEntry>();
            if (!namespace.has(record.operationId)) namespace.set(record.operationId, structuredClone(record));
            this.namespaces.set(namespaceId, namespace);
        };
        return {
            async connect() { connected = true; assertAccess(); },
            async disconnect() { connected = false; },
            async disconnectAll() { connected = false; },
            publishEntry: publish, publishDisposableEntry: publish,
            publishEntries: async (groupId, entries) => {
                for (const entry of entries) await publish(groupId, entry);
                if (entries.some(entry => !this.namespaces.get(namespaceId)?.has(entry.operationId))) {
                    throw new Error('Relay did not retain published records');
                }
            },
            getOperationIds: async () => { assertAccess(); return [...this.namespaces.get(namespaceId)?.keys() ?? []]; },
            getOperationsByIds: async (_groupId, ids) => {
                assertAccess();
                const requested = new Set(ids);
                return structuredClone([...this.namespaces.get(namespaceId)?.values() ?? []].filter(record => requested.has(record.operationId)));
            },
            getOperations: async () => { assertAccess(); return structuredClone([...this.namespaces.get(namespaceId)?.values() ?? []]); },
            consumeEntries: async () => { throw new Error('Not a disposable namespace'); },
            onEntry() {}, onConnectionState() {},
            get connected() { return connected; },
            getConnectedGroups: () => connected ? [namespaceId as GroupId] : [],
        };
    };
}
