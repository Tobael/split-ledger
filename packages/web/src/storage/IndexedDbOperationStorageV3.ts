import {
    appendBatchV3,
    type AppendCommandV3,
    type SigningKeyPair,
    type GroupStateV3,
    signedOperationV3Schema,
    storedRootIdentitySchema,
    deviceIdentitySchema,
    parseIdentityDirectoryRecord,
    type IdentityDirectoryRecord,
    deriveGroupStateV3,
    groupAccessV3Schema,
    groupAccessMatches,
    archiveGroupAccess,
    assertRotatedAccessV3,
    type GroupAccessStorageV3,
    type GroupAccessV3,
    type OperationStorageV3,
    type SignedOperationV3,
} from '@fair-money/core';
import type { IdentityStore, StoredIdentity, StoredRootIdentity } from './IdentityStore';

const DATABASE_NAME = 'fair-money-v3';
const DATABASE_VERSION = 3;
const OPERATIONS = 'operations';
const GROUP_ACCESS = 'groupAccess';
const DIRECTORY_RECORDS = 'directoryRecords';
const HIDDEN_GROUPS = 'hiddenGroups';
const IDENTITY = 'identity';

interface StoredOperationV3 {
    operationId: string;
    groupId: string;
    operation: SignedOperationV3;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
    });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
    return new Promise((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB transaction failed'));
        transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction aborted'));
    });
}

/** Protocol v3 browser operation store. Open a separate database from retired protocols. */
export class IndexedDbOperationStorageV3 implements OperationStorageV3, GroupAccessStorageV3, IdentityStore {
    private readonly databaseName: string;
    private connection?: Promise<IDBDatabase>;

    constructor(databaseName = DATABASE_NAME) {
        this.databaseName = databaseName;
    }

    private get database(): Promise<IDBDatabase> {
        return this.connection ??= this.open(this.databaseName);
    }

    private open(databaseName: string): Promise<IDBDatabase> {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(databaseName, DATABASE_VERSION);
            request.onupgradeneeded = () => {
                const database = request.result;
                // Protocol v3 uses a fresh database.
                for (const storeName of [...database.objectStoreNames]) {
                    database.deleteObjectStore(storeName);
                }
                const operations = database.createObjectStore(OPERATIONS, { keyPath: 'operationId' });
                operations.createIndex('groupId', 'groupId', { unique: false });
                database.createObjectStore(GROUP_ACCESS, { keyPath: 'groupId' });
                const directory = database.createObjectStore(DIRECTORY_RECORDS, { keyPath: 'recordId' });
                directory.createIndex('directoryId', 'directoryId');
                database.createObjectStore(HIDDEN_GROUPS);
                database.createObjectStore(IDENTITY);
            };
            request.onsuccess = () => {
                const database = request.result;
                database.onversionchange = () => database.close();
                resolve(database);
            };
            request.onerror = () => reject(request.error ?? new Error('Unable to open protocol-v3 IndexedDB'));
            request.onblocked = () => reject(new Error('Protocol-v3 IndexedDB is blocked by another Fair Money tab'));
        });
    }

    async putOperation(operation: SignedOperationV3): Promise<void> {
        await this.putOperations([operation]);
    }

    async putOperations(operations: readonly SignedOperationV3[]): Promise<void> {
        if (!operations.length) return;
        const parsed = operations.map(operation => signedOperationV3Schema.parse(operation));
        const transaction = (await this.database).transaction(OPERATIONS, 'readwrite');
        const done = transactionDone(transaction);
        const store = transaction.objectStore(OPERATIONS);
        try {
            const existing = await Promise.all(parsed.map(operation => requestResult(
                store.get(operation.operationId) as IDBRequest<StoredOperationV3 | undefined>,
            )));
            for (const [index, operation] of parsed.entries()) {
                if (existing[index] && existing[index]?.groupId !== operation.groupId) throw new Error('Operation ID already belongs to another group');
                store.put({ operationId: operation.operationId, groupId: operation.groupId, operation } satisfies StoredOperationV3);
            }
        } catch (error) {
            try { transaction.abort(); } catch { /* The browser may have aborted the transaction already. */ }
            await done.catch(() => undefined);
            throw error;
        }
        await done;
    }

    async appendReviewedChanges(
        { groupId, operationCount, frontier }: GroupStateV3,
        actor: SigningKeyPair,
        changes: readonly AppendCommandV3['payload'][],
    ): Promise<void> {
        const history = await this.getOperations(groupId);
        if (history.length !== operationCount || frontier.some(id => !history.some(op => op.operationId === id))) {
            throw new Error('Group changed since preview');
        }
        const additions = appendBatchV3({ history, actor }, changes);
        const transaction = (await this.database).transaction(OPERATIONS, 'readwrite');
        const done = transactionDone(transaction);
        const store = transaction.objectStore(OPERATIONS);
        try {
            const keys = new Set(await requestResult(store.index('groupId').getAllKeys(groupId)));
            if (history.length !== keys.size || history.some(op => !keys.has(op.operationId))) {
                throw new Error('History changed during review');
            }
            for (const operation of additions) {
                store.add({ operationId: operation.operationId, groupId, operation } satisfies StoredOperationV3);
            }
        } catch (error) {
            try { transaction.abort(); } catch { /* The browser may have aborted the transaction already. */ }
            await done.catch(() => undefined);
            throw error;
        }
        await done;
    }

    async getOperation(operationId: string): Promise<SignedOperationV3 | null> {
        const transaction = (await this.database).transaction(OPERATIONS, 'readonly');
        const stored = await requestResult(
            transaction.objectStore(OPERATIONS).get(operationId) as IDBRequest<StoredOperationV3 | undefined>,
        );
        return stored ? signedOperationV3Schema.parse(stored.operation) : null;
    }

    async getOperations(groupId: string): Promise<SignedOperationV3[]> {
        const transaction = (await this.database).transaction(OPERATIONS, 'readonly');
        const records = await requestResult(
            transaction.objectStore(OPERATIONS).index('groupId').getAll(groupId) as IDBRequest<StoredOperationV3[]>,
        );
        return records
            .map(({ operation }) => signedOperationV3Schema.parse(operation))
            .sort((a, b) => a.lamportClock - b.lamportClock || (a.operationId < b.operationId ? -1 : a.operationId > b.operationId ? 1 : 0));
    }

    async getGroupIds(): Promise<string[]> {
        const transaction = (await this.database).transaction([OPERATIONS, GROUP_ACCESS], 'readonly');
        const [records, accessKeys] = await Promise.all([requestResult(
            transaction.objectStore(OPERATIONS).getAll() as IDBRequest<StoredOperationV3[]>,
        ), requestResult(transaction.objectStore(GROUP_ACCESS).getAllKeys())]);
        return [...new Set([...records.map(({ groupId }) => groupId), ...accessKeys.map(String)])].sort();
    }

    async replaceGroups(groups: { access: GroupAccessV3; operations: SignedOperationV3[] }[], directoryRecords: IdentityDirectoryRecord[] = [], identity?: StoredIdentity | null): Promise<void> {
        const validated = groups.map(({ access, operations }) => {
            const parsedAccess = groupAccessV3Schema.parse(access);
            const parsedOperations = operations.map((operation) => signedOperationV3Schema.parse(operation));
            if (parsedOperations.some(({ groupId }) => groupId !== parsedAccess.groupId)) {
                throw new Error('Transferred history belongs to another group');
            }
            deriveGroupStateV3(parsedOperations);
            return { access: parsedAccess, operations: parsedOperations };
        });
        const parsedIdentity = identity ? this.validateIdentity(identity) : identity;
        const parsedDirectoryRecords = directoryRecords.map((record) => parseIdentityDirectoryRecord(record, record.ownerRootPublicKey, record.directoryId));
        const transaction = (await this.database).transaction([OPERATIONS, GROUP_ACCESS, DIRECTORY_RECORDS, HIDDEN_GROUPS, IDENTITY], 'readwrite');
        const done = transactionDone(transaction);
        const operationsStore = transaction.objectStore(OPERATIONS);
        const accessStore = transaction.objectStore(GROUP_ACCESS);
        operationsStore.clear();
        accessStore.clear();
        if (parsedIdentity === null) transaction.objectStore(IDENTITY).clear();
        else if (parsedIdentity) transaction.objectStore(IDENTITY).put(parsedIdentity, 'current');
        transaction.objectStore(DIRECTORY_RECORDS).clear();
        transaction.objectStore(HIDDEN_GROUPS).clear();
        for (const record of parsedDirectoryRecords) transaction.objectStore(DIRECTORY_RECORDS).put(record);
        for (const { access, operations } of validated) {
            accessStore.put(access);
            for (const operation of operations) {
                operationsStore.put({ operationId: operation.operationId, groupId: operation.groupId, operation } satisfies StoredOperationV3);
            }
        }
        await done;
    }

    // Compound keys keep presentation preferences separate from deletion markers.
    async setArchived(groupId: string, archived: boolean): Promise<void> {
        const transaction = (await this.database).transaction(HIDDEN_GROUPS, 'readwrite');
        const store = transaction.objectStore(HIDDEN_GROUPS);
        const key = ['archive', groupId];
        if (archived) store.put(true, key);
        else store.delete(key);
        await transactionDone(transaction);
    }

    async archivedGroupIds(): Promise<Set<string>> {
        const store = (await this.database).transaction(HIDDEN_GROUPS).objectStore(HIDDEN_GROUPS);
        const keys = await requestResult(store.getAllKeys());
        return new Set(keys.flatMap(key => Array.isArray(key) && key.length === 2
            && key[0] === 'archive' && typeof key[1] === 'string' ? [key[1]] : []));
    }

    async deleteGroup(groupId: string): Promise<void> {
        const transaction = (await this.database).transaction([OPERATIONS, GROUP_ACCESS, HIDDEN_GROUPS], 'readwrite');
        transaction.objectStore(HIDDEN_GROUPS).delete(['archive', groupId]);
        transaction.objectStore(HIDDEN_GROUPS).put(true, groupId);
        const store = transaction.objectStore(OPERATIONS);
        const keys = await requestResult(store.index('groupId').getAllKeys(groupId));
        for (const key of keys) store.delete(key);
        transaction.objectStore(GROUP_ACCESS).delete(groupId);
        await transactionDone(transaction);
    }

    async storeGroupAccess(access: GroupAccessV3): Promise<void> {
        const parsed = groupAccessV3Schema.parse(access);
        const transaction = (await this.database).transaction(GROUP_ACCESS, 'readwrite');
        const store = transaction.objectStore(GROUP_ACCESS);
        const existing = await requestResult(store.get(parsed.groupId)) as GroupAccessV3 | undefined;
        if (existing && !groupAccessMatches(existing, parsed)) {
            throw new Error('Group access conflicts with retained access');
        }
        store.put(existing && (existing.previousEpochs || parsed.previousEpochs) ? archiveGroupAccess(existing, parsed) : parsed);
        await transactionDone(transaction);
    }

    async advanceGroupAccess(previous: GroupAccessV3, next: GroupAccessV3): Promise<void> {
        await this.commitKeyRotation(previous, [], [], next);
    }

    async commitKeyRotation(previous: GroupAccessV3, expectedIds: string[], additions: SignedOperationV3[], next: GroupAccessV3): Promise<void> {
        const parsed = groupAccessV3Schema.parse(next);
        if (parsed.groupId !== previous.groupId) throw new Error('Rotation group mismatch');
        const transaction = (await this.database).transaction([GROUP_ACCESS, OPERATIONS, HIDDEN_GROUPS], 'readwrite');
        const done = transactionDone(transaction);
        const accesses = transaction.objectStore(GROUP_ACCESS);
        const operations = transaction.objectStore(OPERATIONS);
        try {
            const retained = await requestResult(accesses.get(previous.groupId)) as GroupAccessV3 | undefined;
            if (!retained || !groupAccessMatches(retained, previous) || await requestResult(transaction.objectStore(HIDDEN_GROUPS).get(previous.groupId))) {
                throw new Error('Group access changed during rotation');
            }
            const current = await requestResult(operations.index('groupId').getAll(previous.groupId)) as StoredOperationV3[];
            const expected = new Set(expectedIds);
            if (additions.length && (current.length !== expected.size || current.some(record => !expected.has(record.operationId)))) {
                throw new Error('History changed during key rotation');
            }
            const history = [...current.map(record => record.operation), ...additions];
            deriveGroupStateV3(history);
            assertRotatedAccessV3(parsed, history, true);
            for (const operation of additions) operations.put({ operationId: operation.operationId, groupId: operation.groupId, operation } satisfies StoredOperationV3);
            accesses.put(parsed);
        } catch (error) {
            try { transaction.abort(); } catch { /* Already aborted or completed. */ }
            await done.catch(() => undefined);
            throw error;
        }
        await done;
    }

    async getGroupAccess(groupId: string): Promise<GroupAccessV3 | null> {
        const transaction = (await this.database).transaction(GROUP_ACCESS, 'readonly');
        const stored = await requestResult(
            transaction.objectStore(GROUP_ACCESS).get(groupId) as IDBRequest<GroupAccessV3 | undefined>,
        );
        return stored ? groupAccessV3Schema.parse(stored) : null;
    }

    async deleteGroupAccess(groupId: string): Promise<void> {
        const transaction = (await this.database).transaction(GROUP_ACCESS, 'readwrite');
        transaction.objectStore(GROUP_ACCESS).delete(groupId);
        await transactionDone(transaction);
    }

    private validateIdentity(identity: StoredIdentity): StoredIdentity {
        const root = storedRootIdentitySchema.parse(identity.root) as StoredRootIdentity;
        const device = deviceIdentitySchema.parse(identity.device) as StoredIdentity['device'];
        if (device.rootPublicKey !== root.rootKeyPair.publicKey) throw new Error('Device does not belong to stored identity');
        return { root, device };
    }

    async loadIdentity(): Promise<StoredIdentity | null> {
        const transaction = (await this.database).transaction(IDENTITY, 'readonly');
        const stored = await requestResult(transaction.objectStore(IDENTITY).get('current')) as StoredIdentity | undefined;
        return stored ? this.validateIdentity(stored) : null;
    }

    /** Check writes before onboarding. The probe exists only inside this transaction. */
    async checkWritable(): Promise<void> {
        const transaction = (await this.database).transaction(IDENTITY, 'readwrite');
        const store = transaction.objectStore(IDENTITY);
        store.put(true, 'write-probe');
        const read = store.get('write-probe');
        store.delete('write-probe');
        await transactionDone(transaction);
        if (read.result !== true) throw new Error('IndexedDB write check failed');
    }

    async saveIdentity(identity: StoredIdentity): Promise<void> {
        const parsed = this.validateIdentity(identity);
        const transaction = (await this.database).transaction(IDENTITY, 'readwrite');
        const done = transactionDone(transaction);
        transaction.objectStore(IDENTITY).put(parsed, 'current');
        await done;
    }

    async getDirectoryRecords(directoryId: string): Promise<IdentityDirectoryRecord[]> {
        const transaction = (await this.database).transaction(DIRECTORY_RECORDS, 'readonly');
        const records = await requestResult(transaction.objectStore(DIRECTORY_RECORDS).index('directoryId').getAll(directoryId)) as IdentityDirectoryRecord[];
        return records.map((record) => parseIdentityDirectoryRecord(record, record.ownerRootPublicKey, directoryId));
    }

    async putDirectoryRecords(records: IdentityDirectoryRecord[]): Promise<void> {
        const parsed = records.map((record) => parseIdentityDirectoryRecord(record, record.ownerRootPublicKey, record.directoryId));
        const transaction = (await this.database).transaction(DIRECTORY_RECORDS, 'readwrite');
        const done = transactionDone(transaction);
        for (const record of parsed) transaction.objectStore(DIRECTORY_RECORDS).put(record);
        await done;
    }

    async isGroupHidden(groupId: string): Promise<boolean> {
        const transaction = (await this.database).transaction(HIDDEN_GROUPS, 'readonly');
        return (await requestResult(transaction.objectStore(HIDDEN_GROUPS).get(groupId))) === true;
    }

    async close(): Promise<void> {
        (await this.connection)?.close();
    }
}
