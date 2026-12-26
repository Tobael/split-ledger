import { deviceKeyAgreementPublicKey } from '@fair-money/core';
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    createGroupCommandV3,
    createGroupAccessV3,
    GroupServiceV3,
    createParticipantSlotCommandV3,
    generateKeyPair,
    createRootIdentity,
    createDeviceIdentity,
} from '@fair-money/core';
import { IndexedDbOperationStorageV3 } from './IndexedDbOperationStorageV3';

const databases: string[] = [];
const storages: IndexedDbOperationStorageV3[] = [];

afterEach(async () => {
    await Promise.all(storages.splice(0).map((storage) => storage.close()));
    await Promise.all(databases.splice(0).map((name) => new Promise<void>((resolve, reject) => {
        const request = indexedDB.deleteDatabase(name);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    })));
});

describe('IndexedDbOperationStorageV3', () => {
    it('checks writes before onboarding even when reading an empty store works', async () => {
        const databaseName = `fair-money-v3-test-${crypto.randomUUID()}`;
        databases.push(databaseName);
        const storage = new IndexedDbOperationStorageV3(databaseName);
        storages.push(storage);
        await storage.checkWritable();
        expect(await storage.loadIdentity()).toBeNull();
        const write = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementationOnce(() => {
            throw new DOMException('Write blocked', 'QuotaExceededError');
        });
        try {
            await expect(storage.checkWritable()).rejects.toMatchObject({ name: 'QuotaExceededError' });
        } finally {
            write.mockRestore();
        }
    });

    it('applies reviewed imports atomically and rejects stale previews', async () => {
        const name = crypto.randomUUID();
        databases.push(name);
        const storage = new IndexedDbOperationStorageV3(name);
        storages.push(storage);
        const service = new GroupServiceV3(storage);
        const creator = generateKeyPair();
        const actor = generateKeyPair();
        const { groupId } = await service.createGroup({ creator, creatorDisplayName: 'Alex', groupName: 'Trip' });
        await service.authorizeDevice(groupId, creator, actor, 'Phone', deviceKeyAgreementPublicKey(createDeviceIdentity(creator, 'Test')));
        const state = (await service.getGroupState(groupId))!;
        const participantId = crypto.randomUUID();
        const changes = [
            { type: 'ParticipantSlotCreated', participantId, displayName: 'Bob' },
            { type: 'ExpenseCreated', expenseId: crypto.randomUUID(), expense: {
                description: 'Tea', currency: 'EUR', paidBy: participantId, amountMinorUnits: 200, splits: { [state.creatorParticipantId]: 200 },
            } },
        ] as const;
        const original = IDBObjectStore.prototype.add;
        let writes = 0;
        const spy = vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementation(function (this: IDBObjectStore, value) {
            if (++writes === 2) throw new DOMException('Full', 'QuotaExceededError');
            return original.call(this, value);
        });
        try {
            await expect(storage.appendReviewedChanges(state, actor, changes)).rejects.toThrow('Full');
        } finally { spy.mockRestore(); }
        expect(await service.getGroupState(groupId)).toEqual(state);
        await storage.appendReviewedChanges(state, actor, changes);
        expect((await service.getGroupState(groupId))?.balances.EUR[participantId]).toBe(200);
        await expect(storage.appendReviewedChanges(state, actor, changes)).rejects.toThrow('changed');
    });

    it('persists archives without hiding, deleting or replacing group access', async () => {
        const name = crypto.randomUUID();
        databases.push(name);
        const storage = new IndexedDbOperationStorageV3(name);
        const reopened = new IndexedDbOperationStorageV3(name);
        storages.push(storage, reopened);
        const id = crypto.randomUUID();
        const access = createGroupAccessV3(id, 'wss://relay.example/ws/v3');
        await storage.storeGroupAccess(access);
        await storage.setArchived(id, true);
        expect(await reopened.archivedGroupIds()).toEqual(new Set([id]));
        expect(await reopened.isGroupHidden(id)).toBe(false);
        expect(await reopened.getGroupAccess(id)).toEqual(access);
        await reopened.setArchived(id, false);
        expect(await storage.archivedGroupIds()).toEqual(new Set());
        await storage.setArchived(id, true);
        await storage.deleteGroup(id);
        expect(await reopened.isGroupHidden(id)).toBe(true);
        expect(await reopened.archivedGroupIds()).toEqual(new Set());
    });

    it('implements isolated, idempotent protocol-v3 operation-set persistence', async () => {
        const databaseName = `fair-money-v3-test-${crypto.randomUUID()}`;
        databases.push(databaseName);
        const storage = new IndexedDbOperationStorageV3(databaseName);
        storages.push(storage);
        const creator = generateKeyPair();
        const root = createGroupCommandV3({
            groupName: 'Trip', creatorDisplayName: 'Alice', creator,
            groupId: '018cc251-f400-7000-8000-000000000001',
            creatorParticipantId: '018cc251-f400-7000-8000-000000000002',
        });
        const slot = createParticipantSlotCommandV3(
            { history: [root], actor: creator },
            'Bob', '018cc251-f400-7000-8000-000000000003',
        );

        await storage.putOperation(root);
        await storage.putOperation(slot);
        const access = createGroupAccessV3(root.groupId, 'wss://relay.example/ws/v3');
        await storage.storeGroupAccess(access);
        await storage.putOperation(slot);

        expect(await storage.getOperation(root.operationId)).toEqual(root);
        expect(await storage.getOperations(root.groupId)).toEqual([root, slot]);
        expect(await storage.getGroupIds()).toEqual([root.groupId]);
        expect(await storage.getGroupAccess(root.groupId)).toEqual(access);
        await storage.deleteGroup(root.groupId);
        expect(await storage.getOperation(root.operationId)).toBeNull();
        expect(await storage.getGroupIds()).toEqual([]);
        expect(await storage.getGroupAccess(root.groupId)).toBeNull();
    });

    it('persists identity and device together and validates key ownership before writing', async () => {
        const databaseName = `fair-money-v3-test-${crypto.randomUUID()}`;
        databases.push(databaseName);
        const storage = new IndexedDbOperationStorageV3(databaseName);
        storages.push(storage);
        const root = { ...createRootIdentity('Alice'), directoryAccess: createGroupAccessV3(crypto.randomUUID(), 'wss://relay.example/ws/v3') };
        const device = createDeviceIdentity(root.rootKeyPair, 'Phone');
        await storage.saveIdentity({ root, device });
        const reopened = new IndexedDbOperationStorageV3(databaseName);
        storages.push(reopened);
        expect(await reopened.loadIdentity()).toEqual({ root, device });
        const unrelated = createRootIdentity('Mallory');
        await expect(storage.saveIdentity({ root, device: createDeviceIdentity(unrelated.rootKeyPair, 'Other') })).rejects.toThrow('does not belong');
        await expect(storage.saveIdentity({ root: { ...root, rootKeyPair: { ...root.rootKeyPair, publicKey: unrelated.rootKeyPair.publicKey } }, device })).rejects.toThrow('does not match');
        expect(await reopened.loadIdentity()).toEqual({ root, device });
        await storage.replaceGroups([], [], null);
        expect(await reopened.loadIdentity()).toBeNull();
    });

    it('rejects malformed operations before writing', async () => {
        const databaseName = `fair-money-v3-test-${crypto.randomUUID()}`;
        databases.push(databaseName);
        const storage = new IndexedDbOperationStorageV3(databaseName);
        storages.push(storage);
        await expect(storage.putOperation({ operationId: 'invalid' } as never)).rejects.toThrow();
        await expect(storage.storeGroupAccess({ groupId: 'invalid' } as never)).rejects.toThrow();
    });

    it('reloads a service-projected group and its access material', async () => {
        const databaseName = `fair-money-v3-test-${crypto.randomUUID()}`;
        databases.push(databaseName);
        const firstStorage = new IndexedDbOperationStorageV3(databaseName);
        storages.push(firstStorage);
        const service = new GroupServiceV3(firstStorage);
        const creator = generateKeyPair();
        const state = await service.createGroup({
            groupName: 'Reloaded trip', creatorDisplayName: 'Alice', creator,
            groupId: '018cc251-f400-7000-8000-000000000001',
            creatorParticipantId: '018cc251-f400-7000-8000-000000000002',
        });
        const access = createGroupAccessV3(state.groupId, 'wss://relay.example/ws/v3');
        await firstStorage.storeGroupAccess(access);
        await firstStorage.close();

        const reopenedStorage = new IndexedDbOperationStorageV3(databaseName);
        storages.push(reopenedStorage);
        const reopenedService = new GroupServiceV3(reopenedStorage);

        expect(await reopenedService.getGroupState(state.groupId)).toEqual(state);
        expect(await reopenedStorage.getGroupAccess(state.groupId)).toEqual(access);
    });
});
