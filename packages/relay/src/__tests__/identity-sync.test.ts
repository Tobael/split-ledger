import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import {
    createDeviceIdentity, deviceKeyAgreementPublicKey, createGroupAccessV3, createRootIdentity, GroupServiceV3, IdentitySyncService,
    groupAccessFromInviteV3, parseInviteV3, synchronizeGroupV3, createRelayForAccess, relayNamespaceId, type GroupId,
    InMemoryOperationStorageV3, type GroupAccessV3, type IdentityDirectoryRecord, type IdentitySyncStorage, type SignedOperationV3,
    generateKeyPair, signOperationV3, exchangeEncryptedSet,
} from '@fair-money/core';
import { startRelay } from '../server.js';

class DeviceStore extends InMemoryOperationStorageV3 implements IdentitySyncStorage {
    private readonly access = new Map<string, GroupAccessV3>();
    private readonly records = new Map<string, IdentityDirectoryRecord>();
    async getGroupIds() { return [...new Set([...await super.getGroupIds(), ...this.access.keys()])]; }
    async storeGroupAccess(value: GroupAccessV3) { this.access.set(value.groupId, structuredClone(value)); }
    async commitKeyRotation(previous: GroupAccessV3, expectedIds: string[], operations: SignedOperationV3[], next: GroupAccessV3) {
        if (operations.length && (await this.getOperations(previous.groupId)).length !== expectedIds.length) throw new Error('History changed');
        for (const operation of operations) await this.putOperation(operation);
        await this.storeGroupAccess(next);
    }
    async advanceGroupAccess(_previous: GroupAccessV3, next: GroupAccessV3) { await this.storeGroupAccess(next); }
    async getGroupAccess(id: string) { return this.access.get(id) ?? null; }
    async deleteGroupAccess(id: string) { this.access.delete(id); }
    async getDirectoryRecords(id: string) { return [...this.records.values()].filter((record) => record.directoryId === id); }
    async putDirectoryRecords(records: IdentityDirectoryRecord[]) { for (const record of records) this.records.set(record.recordId, record); }
    async isGroupHidden() { return false; }
}

describe('identity discovery through the real relay', () => {
    it.each([400, 2400])('synchronizes %i expenses including a poisoned branch in one attempt', async (count) => {
        vi.stubGlobal('WebSocket', WebSocket);
        const relay = startRelay({ port: 0, dbPath: ':memory:', admissionDifficultyBits: 0, maxUploadBytesPerIpPerMinute: 64 * 1024 * 1024 });
        try {
            await new Promise(resolve => setTimeout(resolve, 50));
            const access = createGroupAccessV3(crypto.randomUUID(), `ws://127.0.0.1:${relay.address().port}/ws/v3`);
            const source = new GroupServiceV3(new InMemoryOperationStorageV3());
            const creator = generateKeyPair();
            const device = generateKeyPair();
            const state = await source.createGroup({ creator, creatorDisplayName: 'Alice', groupName: 'Large history', groupId: access.groupId });
            let parent = await source.authorizeDevice(access.groupId, creator, device, 'Phone', deviceKeyAgreementPublicKey(createDeviceIdentity(creator, 'Test')));
            const history = await source.getOperations(access.groupId);
            const expense = { description: 'Shared expense', amountMinorUnits: 100, currency: 'EUR', paidBy: state.creatorParticipantId, splits: { [state.creatorParticipantId]: 100 } };
            for (let index = 0; index < count; index++) {
                parent = signOperationV3({ protocolVersion: 3, signatureSuite: 'ml-dsa-65', groupId: access.groupId, parents: [parent.operationId], lamportClock: parent.lamportClock + 1,
                    createdAt: index + 1, actorPublicKey: device.publicKey, payload: { type: 'ExpenseCreated', expenseId: crypto.randomUUID(), expense } }, device.secretKey);
                history.push(parent);
            }
            const attacker = generateKeyPair();
            const poisonedParent = history[Math.floor(count / 2)]!;
            const poisoned = signOperationV3({ protocolVersion: 3, signatureSuite: 'ml-dsa-65', groupId: access.groupId, parents: [poisonedParent.operationId], lamportClock: poisonedParent.lamportClock + 1,
                createdAt: 1, actorPublicKey: attacker.publicKey, payload: { type: 'ExpenseCreated', expenseId: crypto.randomUUID(), expense } }, attacker.secretKey);
            const descendant = signOperationV3({ protocolVersion: 3, signatureSuite: 'ml-dsa-65', groupId: access.groupId, parents: [poisoned.operationId], lamportClock: poisoned.lamportClock + 1,
                createdAt: 1, actorPublicKey: device.publicKey, payload: { type: 'ExpenseCreated', expenseId: crypto.randomUUID(), expense } }, device.secretKey);
            await exchangeEncryptedSet({ access, local: async () => [...history, poisoned, descendant], id: record => record.operationId,
                parse: value => value as SignedOperationV3, accept: async () => {} });
            const storage = new InMemoryOperationStorageV3();
            const persisted = vi.spyOn(storage, 'putOperations');
            const receiver = new GroupServiceV3(storage);
            const result = await synchronizeGroupV3(receiver, access);
            expect(result.waitingForHistory).toBe(false);
            expect(Object.keys(result.state!.expenses)).toHaveLength(count);
            expect(persisted).toHaveBeenCalledTimes(1);
            expect(await storage.getOperation(poisoned.operationId)).toBeNull();
            expect(await storage.getOperation(descendant.operationId)).toBeNull();
            expect(await storage.getOperations(access.groupId)).toHaveLength(count + 2);
        } finally { vi.unstubAllGlobals(); await relay.close(); }
    }, 60_000);

    it('retries only the missing upload records after a temporary source quota', async () => {
        vi.stubGlobal('WebSocket', WebSocket);
        const relay = startRelay({ port: 0, dbPath: ':memory:', admissionDifficultyBits: 0, maxPublishesPerIpPerMinute: 2 });
        const realNow = Date.now.bind(Date);
        const clock = vi.spyOn(Date, 'now').mockImplementation(() => realNow() - 59_500);
        try {
            await new Promise(resolve => setTimeout(resolve, 50));
            const access = createGroupAccessV3(crypto.randomUUID(), `ws://127.0.0.1:${relay.address().port}/ws/v3`);
            const transport = createRelayForAccess(access);
            const id = access.groupId as GroupId;
            await transport.connect(id);
            const entries = Array.from({ length: 3 }, (_, index) => ({ operationId: (index + 1).toString(16).padStart(64, '0'), encryptedOperation: 'YWJj' }));
            await transport.publishEntry(id, entries[0]!);
            expect(await transport.getOperationIds!(id)).toEqual([entries[0]!.operationId]);
            clock.mockRestore();
            await transport.publishEntries!(id, entries.slice(1));
            expect(new Set(await transport.getOperationIds!(id))).toEqual(new Set(entries.map(entry => entry.operationId)));
            await transport.disconnectAll();
        } finally { clock.mockRestore(); vi.unstubAllGlobals(); await relay.close(); }
    });

    it('synchronizes rotated group epochs through the opaque relay without revealing new records to the old capability', async () => {
        vi.stubGlobal('WebSocket', WebSocket);
        const relay = startRelay({ port: 0, dbPath: join(tmpdir(), `rotation-${crypto.randomUUID()}.db`), admissionDifficultyBits: 0 });
        try {
            await new Promise(resolve => setTimeout(resolve, 100));
            const address = relay.address();
            const url = `ws://${address.host === '0.0.0.0' ? '127.0.0.1' : address.host}:${address.port}/ws/v3`;
            const creatorRoot = createRootIdentity('Alice');
            const creator = { ...creatorRoot, device: createDeviceIdentity(creatorRoot.rootKeyPair, 'Phone'), directoryAccess: createGroupAccessV3(crypto.randomUUID(), url) };
            const removedRoot = createRootIdentity('Bob');
            const removed = { ...removedRoot, device: createDeviceIdentity(removedRoot.rootKeyPair, 'Phone'), directoryAccess: createGroupAccessV3(crypto.randomUUID(), url) };
            const creatorStore = new DeviceStore();
            const removedStore = new DeviceStore();
            const groups = new GroupServiceV3(creatorStore);
            const state = await groups.createGroup({ creator: creator.rootKeyPair, creatorDisplayName: 'Alice', groupName: 'Trip',
                rotationCoordinatorDevicePublicKey: creator.device.deviceKeyPair.publicKey });
            const id = state.groupId;
            const access = createGroupAccessV3(id, url);
            await creatorStore.storeGroupAccess(access);
            await groups.authorizeDevice(id, creator.rootKeyPair, creator.device.deviceKeyPair, 'Phone', deviceKeyAgreementPublicKey(creator.device));
            const slot = crypto.randomUUID();
            await groups.createParticipantSlot(id, creator.rootKeyPair, 'Bob', slot);
            const { invite } = await groups.issueInviteForGroup(id, { ...access, actor: creator.rootKeyPair, participantId: slot, joinBaseUrl: 'https://join.example' });
            await groups.claimInvite(removed.rootKeyPair, invite.url);
            await groups.authorizeDevice(id, removed.rootKeyPair, removed.device.deviceKeyPair, 'Phone', deviceKeyAgreementPublicKey(removed.device));
            const remote = new GroupServiceV3(removedStore);
            await remote.acceptOperations(id, await groups.getOperations(id));
            await removedStore.storeGroupAccess(access);
            const sync = new IdentitySyncService(creatorStore, creator);
            expect((await sync.synchronize()).errors.size).toBe(0);
            await groups.disableParticipantSlot(id, creator.rootKeyPair, slot);
            expect((await sync.synchronize()).errors.size).toBe(0);
            const rotated = (await creatorStore.getGroupAccess(id))!;
            expect(rotated.keyEpoch).toBe(1);
            const expense = await groups.createExpense(id, creator.device.deviceKeyPair, {
                description: 'After rotation', currency: 'EUR', amountMinorUnits: 100,
                paidBy: state.creatorParticipantId, splits: { [state.creatorParticipantId]: 100 },
            });
            expect((await sync.synchronize()).errors.size).toBe(0);
            const oldRelay = createRelayForAccess(access);
            const newRelay = createRelayForAccess(rotated);
            try {
                await oldRelay.connect(id as GroupId);
                await newRelay.connect(relayNamespaceId(rotated) as GroupId);
                const historical = await oldRelay.getOperations(id as GroupId);
                expect(historical.some(entry => entry.operationId === rotated.rotationOperationId)).toBe(true);
                expect(historical.some(entry => entry.operationId === expense.operationId)).toBe(false);
                expect((await newRelay.getOperations(relayNamespaceId(rotated) as GroupId)).some(entry => entry.operationId === expense.operationId)).toBe(true);
            } finally { await oldRelay.disconnectAll(); await newRelay.disconnectAll(); }
            await new IdentitySyncService(removedStore, removed).synchronize();
            expect((await removedStore.getGroupAccess(id))?.groupSecret).toBe(access.groupSecret);
            expect(await remote.getOperations(id)).not.toContainEqual(expense);
        } finally { vi.unstubAllGlobals(); await relay.close(); }
    });

    it.each(['targeted', 'any-unclaimed-slot-reusable'] as const)('joins a separate identity through a compact %s invitation', async (scope) => {
        vi.stubGlobal('WebSocket', WebSocket);
        const relay = startRelay({ port: 0, dbPath: join(tmpdir(), `compact-invite-${crypto.randomUUID()}.db`), admissionDifficultyBits: 8, pageSize: 2 });
        try {
            await new Promise((resolve) => setTimeout(resolve, 100));
            const address = relay.address();
            const url = `ws://${address.host === '0.0.0.0' ? '127.0.0.1' : address.host}:${address.port}/ws/v3`;
            const creator = createRootIdentity('Alice');
            const recipient = createRootIdentity('Bob');
            const creatorGroups = new GroupServiceV3(new InMemoryOperationStorageV3());
            const recipientGroups = new GroupServiceV3(new InMemoryOperationStorageV3());
            const state = await creatorGroups.createGroup({ creator: creator.rootKeyPair, groupName: 'Trip', creatorDisplayName: 'Alice' });
            const participantId = crypto.randomUUID();
            await creatorGroups.createParticipantSlot(state.groupId, creator.rootKeyPair, 'Bob', participantId);
            const access = createGroupAccessV3(state.groupId, url);
            const issued = await creatorGroups.issueInviteForGroup(state.groupId, {
                ...access, actor: creator.rootKeyPair, scope, participantId: scope === 'targeted' ? participantId : undefined,
                joinBaseUrl: 'https://join.example',
            });
            const invite = parseInviteV3(issued.invite.url);
            const receivedAccess = groupAccessFromInviteV3(invite);
            await synchronizeGroupV3(creatorGroups, access);
            await synchronizeGroupV3(recipientGroups, receivedAccess);
            await recipientGroups.claimInvite(recipient.rootKeyPair, issued.invite.url, scope === 'any-unclaimed-slot-reusable' ? participantId : undefined);
            await synchronizeGroupV3(recipientGroups, receivedAccess);
            await synchronizeGroupV3(creatorGroups, access);
            const synced = await synchronizeGroupV3(creatorGroups, access);
            expect(synced.state?.participants[participantId]?.status).toBe('claimed');
            expect(synced.state?.participants[participantId]?.claimedRootPublicKey === recipient.rootKeyPair.publicKey).toBe(true);
            expect(synced.state?.capabilities[invite.capabilityId]?.status).toBe(scope === 'targeted' ? 'consumed' : 'active');
        } finally {
            await relay.close();
            vi.unstubAllGlobals();
        }
    }, 20_000);

    it('allows independent identities to claim different slots using one reusable invite through the encrypted relay', async () => {
        vi.stubGlobal('WebSocket', WebSocket);
        const relay = startRelay({ port: 0, dbPath: join(tmpdir(), `reusable-invite-${crypto.randomUUID()}.db`), admissionDifficultyBits: 8, pageSize: 2 });
        try {
            await new Promise((resolve) => setTimeout(resolve, 100));
            const address = relay.address();
            const url = `ws://${address.host === '0.0.0.0' ? '127.0.0.1' : address.host}:${address.port}/ws/v3`;
            const creator = createRootIdentity('Alice');
            const bob = createRootIdentity('Bob');
            const charlie = createRootIdentity('Charlie');
            const creatorGroups = new GroupServiceV3(new InMemoryOperationStorageV3());
            const bobGroups = new GroupServiceV3(new InMemoryOperationStorageV3());
            const charlieGroups = new GroupServiceV3(new InMemoryOperationStorageV3());
            const { groupId } = await creatorGroups.createGroup({ creator: creator.rootKeyPair, groupName: 'Trip', creatorDisplayName: 'Alice' });
            const bobId = crypto.randomUUID();
            const charlieId = crypto.randomUUID();
            await creatorGroups.createParticipantSlot(groupId, creator.rootKeyPair, 'Bob', bobId);
            await creatorGroups.createParticipantSlot(groupId, creator.rootKeyPair, 'Charlie', charlieId);
            const access = createGroupAccessV3(groupId, url);
            const issued = await creatorGroups.issueInviteForGroup(groupId, {
                ...access, actor: creator.rootKeyPair, scope: 'any-unclaimed-slot-reusable', joinBaseUrl: 'https://join.example',
            });
            const invite = parseInviteV3(issued.invite.url);
            const receivedAccess = groupAccessFromInviteV3(invite);
            await synchronizeGroupV3(creatorGroups, access);
            await Promise.all([synchronizeGroupV3(bobGroups, receivedAccess), synchronizeGroupV3(charlieGroups, receivedAccess)]);
            await Promise.all([
                bobGroups.claimInvite(bob.rootKeyPair, issued.invite.url, bobId),
                charlieGroups.claimInvite(charlie.rootKeyPair, issued.invite.url, charlieId),
            ]);
            await Promise.all([synchronizeGroupV3(bobGroups, receivedAccess), synchronizeGroupV3(charlieGroups, receivedAccess)]);
            await synchronizeGroupV3(creatorGroups, access);
            const synced = await synchronizeGroupV3(creatorGroups, access);
            expect(synced.state?.participants[bobId]?.claimedRootPublicKey).toBe(bob.rootKeyPair.publicKey);
            expect(synced.state?.participants[charlieId]?.claimedRootPublicKey).toBe(charlie.rootKeyPair.publicKey);
            expect(synced.state?.capabilities[invite.capabilityId]?.status).toBe('active');
            await creatorGroups.revokeInvite(groupId, creator.rootKeyPair, invite.capabilityId);
            await synchronizeGroupV3(creatorGroups, access);
            expect((await synchronizeGroupV3(bobGroups, receivedAccess)).state?.capabilities[invite.capabilityId]?.status).toBe('revoked');
        } finally {
            await relay.close();
            vi.unstubAllGlobals();
        }
    }, 20_000);

    it('discovers a later group, converges after edits, and propagates revocation using encrypted paginated transport', async () => {
        vi.stubGlobal('WebSocket', WebSocket);
        const relay = startRelay({ port: 0, dbPath: join(tmpdir(), `identity-sync-${crypto.randomUUID()}.db`), admissionDifficultyBits: 8, pageSize: 2 });
        try {
            await new Promise((resolve) => setTimeout(resolve, 100));
            const address = relay.address();
            const host = address.host === '0.0.0.0' ? '127.0.0.1' : address.host;
            const url = `ws://${host}:${address.port}/ws/v3`;
            const root = createRootIdentity('Alice');
            const directoryAccess = createGroupAccessV3(crypto.randomUUID(), url);
            const phone = { rootKeyPair: root.rootKeyPair, directoryAccess, device: createDeviceIdentity(root.rootKeyPair, 'Phone') };
            const browser = { ...phone, device: createDeviceIdentity(root.rootKeyPair, 'Browser') };
            const phoneStore = new DeviceStore();
            const browserStore = new DeviceStore();
            const phoneSync = new IdentitySyncService(phoneStore, phone);
            const browserSync = new IdentitySyncService(browserStore, browser);
            expect((await phoneSync.synchronize()).errors.size).toBe(0);
            expect((await browserSync.synchronize()).errors.size).toBe(0);
            const phoneGroups = new GroupServiceV3(phoneStore);
            const group = await phoneGroups.createGroup({ creator: root.rootKeyPair, groupName: 'Created after enrollment', creatorDisplayName: 'Alice' });
            await phoneGroups.authorizeDevice(group.groupId, root.rootKeyPair, phone.device.deviceKeyPair, 'Phone', deviceKeyAgreementPublicKey(phone.device));
            await phoneStore.storeGroupAccess(createGroupAccessV3(group.groupId, url));
            expect((await phoneSync.synchronize()).errors.size).toBe(0);
            expect((await browserSync.synchronize()).errors.size).toBe(0);
            expect(await browserStore.getGroupIds()).toContain(group.groupId);
            const browserGroups = new GroupServiceV3(browserStore);
            const expense = { description: 'Lunch', amountMinorUnits: 1200, currency: 'EUR', paidBy: group.creatorParticipantId, splits: { [group.creatorParticipantId]: 1200 } };
            const created = await browserGroups.createExpense(group.groupId, browser.device.deviceKeyPair, expense);
            expect((await browserSync.synchronize()).errors.size).toBe(0);
            expect((await phoneSync.synchronize()).errors.size).toBe(0);
            if (created.payload.type !== 'ExpenseCreated') throw new Error('Expected expense');
            await phoneGroups.correctExpense(group.groupId, phone.device.deviceKeyPair, created.payload.expenseId, { ...expense, description: 'Corrected on phone' }, 'Correction');
            expect((await phoneSync.synchronize()).errors.size).toBe(0);
            expect((await browserSync.synchronize()).errors.size).toBe(0);
            expect(await phoneGroups.getGroupState(group.groupId)).toEqual(await browserGroups.getGroupState(group.groupId));
            await phoneSync.revokeDevice(browser.device.deviceKeyPair.publicKey);
            expect((await phoneSync.synchronize()).errors.size).toBe(0);
            expect((await browserSync.synchronize()).revoked).toBe(true);
            await expect(browserGroups.createExpense(group.groupId, browser.device.deviceKeyPair, expense)).rejects.toThrow('authorized active participant device');
        } finally {
            await relay.close();
            vi.unstubAllGlobals();
        }
    }, 20_000);
});
