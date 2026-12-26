import { createDeviceIdentity, deviceKeyAgreementPublicKey } from '../identity.js';
import { describe, expect, it } from 'vitest';

import { generateKeyPair } from '../crypto.js';
import {
    appendCommandV3,
    createSettlementCommandV3,
    deriveGroupStateV3,
    GroupServiceV3,
    InMemoryOperationStorageV3,
} from '../protocol-v3/index.js';

const groupId = '018cc251-f400-7000-8000-000000000001';
const aliceId = '018cc251-f400-7000-8000-000000000002';
const bobId = '018cc251-f400-7000-8000-000000000003';
const firstCapabilityId = '018cc251-f400-7000-8000-000000000004';
const secondCapabilityId = '018cc251-f400-7000-8000-000000000005';

describe('GroupServiceV3', () => {
    it('runs the local participant, reissued invite, device, and expense lifecycle', async () => {
        const storage = new InMemoryOperationStorageV3();
        const service = new GroupServiceV3(storage);
        const aliceRoot = generateKeyPair();
        const aliceDevice = generateKeyPair();
        const bobRoot = generateKeyPair();
        const bobDevice = generateKeyPair();

        await service.createGroup({
            groupName: 'Trip', creatorDisplayName: 'Alice', creator: aliceRoot,
            groupId, creatorParticipantId: aliceId, expenseEditPolicy: 'collaborative',
        });
        await service.authorizeDevice(groupId, aliceRoot, aliceDevice, 'Alice phone', deviceKeyAgreementPublicKey(createDeviceIdentity(aliceRoot, 'Test')));
        await service.createParticipantSlot(groupId, aliceRoot, 'Bob', bobId);
        const lostInvite = await service.issueInviteForGroup(groupId, {
            actor: aliceRoot, participantId: bobId, capabilityId: firstCapabilityId,
            joinBaseUrl: 'https://join.example', relayUrl: 'wss://relay.example/ws/v3',
            relayCipherVersion: 1 as const, relayGroupCapability: 'A'.repeat(43), groupSecret: 'B'.repeat(42) + 'A',
        });
        await service.revokeInvite(groupId, aliceRoot, firstCapabilityId);
        const replacementInvite = await service.issueInviteForGroup(groupId, {
            actor: aliceRoot, participantId: bobId, capabilityId: secondCapabilityId,
            joinBaseUrl: 'https://join.example', relayUrl: 'wss://relay.example/ws/v3',
            relayCipherVersion: 1 as const, relayGroupCapability: 'A'.repeat(43), groupSecret: 'B'.repeat(42) + 'A',
        });

        await expect(service.claimInvite(bobRoot, lostInvite.invite.url)).rejects.toThrow();
        await service.claimInvite(bobRoot, replacementInvite.invite.url);
        await service.authorizeDevice(groupId, bobRoot, bobDevice, 'Bob phone', deviceKeyAgreementPublicKey(createDeviceIdentity(bobRoot, 'Test')));
        await service.createExpense(groupId, aliceDevice, {
            description: 'Dinner', amountMinorUnits: 1000, currency: 'EUR',
            paidBy: aliceId, splits: { [aliceId]: 400, [bobId]: 600 },
        }, '018cc251-f400-7000-8000-000000000010');
        await service.createExpense(groupId, bobDevice, {
            description: 'Taxi', amountMinorUnits: 500, currency: 'EUR',
            paidBy: bobId, splits: { [aliceId]: 250, [bobId]: 250 },
        }, '018cc251-f400-7000-8000-000000000011');
        await service.correctExpense(
            groupId, aliceDevice, '018cc251-f400-7000-8000-000000000010',
            {
                description: 'Dinner with tip', amountMinorUnits: 1200, currency: 'EUR',
                paidBy: aliceId, splits: { [aliceId]: 500, [bobId]: 700 },
            },
            'Added tip',
        );
        await service.voidExpense(
            groupId, bobDevice, '018cc251-f400-7000-8000-000000000011', 'Duplicate',
        );

        const state = await service.getGroupState(groupId);
        expect(state?.participants[bobId]).toMatchObject({
            displayName: 'Bob', status: 'claimed', claimedRootPublicKey: bobRoot.publicKey,
        });
        expect(state?.capabilities[firstCapabilityId]?.status).toBe('revoked');
        expect(state?.capabilities[secondCapabilityId]?.status).toBe('consumed');
        expect(state?.expenses['018cc251-f400-7000-8000-000000000010']).toMatchObject({ status: 'effective' });
        expect(state?.expenses['018cc251-f400-7000-8000-000000000011']).toMatchObject({ status: 'void' });
        expect(state?.balances.EUR).toEqual({ [aliceId]: 700, [bobId]: -700 });
        await expect(service.disableParticipantSlot(groupId, aliceDevice, bobId)).rejects.toThrow('open balance');
        const pay = (amount: number) => service.createSettlement(groupId, bobDevice, bobId, aliceId, amount, 'EUR');
        const history = await service.getOperations(groupId);
        const offline = createSettlementCommandV3({ history, actor: bobDevice }, bobId, aliceId, 700, 'EUR');
        const first = await pay(300);
        const merged = deriveGroupStateV3([...history, offline, first]);
        expect(merged).toEqual(deriveGroupStateV3([...history, first, offline]));
        expect(Object.values(merged.settlements).map(entry => entry.concurrent)).toEqual([true, true]);
        const winner = [first, offline].sort((a, b) => a.operationId < b.operationId ? -1 : 1)[0]!;
        const outstandingAfterMerge = winner === first ? 400 : 0;
        expect(merged.balances.EUR).toEqual({ [aliceId]: outstandingAfterMerge, [bobId]: -outstandingAfterMerge || 0 });
        expect(Object.values(merged.settlements).filter(payment => payment.exceedsBalance)).toHaveLength(1);
        const parallel = [...history, first, offline];
        const payload = { type: 'SettlementVoided', paymentOperationId: offline.operationId } as const;
        expect(() => appendCommandV3({ history: parallel, actor: aliceDevice, payload })).toThrow('original payer');
        const cancelled = appendCommandV3({ history: parallel, actor: bobDevice, payload });
        const corrected = deriveGroupStateV3([...parallel, cancelled]);
        const remaining = winner === first ? 400 : 700;
        expect(corrected.balances.EUR).toEqual({ [aliceId]: remaining, [bobId]: -remaining });
        expect(Object.values(corrected.settlements).filter(payment => payment.voidedAt)).toHaveLength(1);
        expect(Object.values(corrected.settlements).some(payment => payment.concurrent)).toBe(false);
        expect(() => appendCommandV3({ history: [...parallel, cancelled], actor: bobDevice, payload })).toThrow('already voided');
        expect(Object.values(corrected.revisions).map(entries => entries.map(entry => entry.payload.type))).toEqual([
            ['ExpenseCreated', 'ExpenseCorrected'], ['ExpenseCreated', 'ExpenseVoided'],
        ]);
        // The local service still contains only the first payment. The merged
        // history and its void were projected separately above.
        await expect(pay(401)).rejects.toThrow('exceeds');
        expect((await service.getGroupState(groupId))?.balances.EUR).toEqual({ [aliceId]: 400, [bobId]: -400 });
        await pay(400);
        const sequential = await service.getGroupState(groupId);
        expect(Object.values(sequential!.settlements).map(entry => entry.concurrent)).toEqual([false, false]);
        await service.disableParticipantSlot(groupId, aliceDevice, bobId);
        const operations = await service.getOperations(groupId);
        expect(operations.some((operation) => operation.signatureSuite === 'ml-dsa-65')).toBe(true);
        expect(operations.every((operation) => operation.signatureSuite === 'ml-dsa-65')).toBe(true);
    });

    it('validates a remote operation union before persisting it', async () => {
        const source = new GroupServiceV3(new InMemoryOperationStorageV3());
        const targetStorage = new InMemoryOperationStorageV3();
        const target = new GroupServiceV3(targetStorage);
        const creator = generateKeyPair();
        await source.createGroup({
            groupName: 'Trip', creatorDisplayName: 'Alice', creator,
            groupId, creatorParticipantId: aliceId,
        });
        await source.createParticipantSlot(groupId, creator, 'Bob', bobId);

        const sourceOperations = await source.getOperations(groupId);
        const state = await target.acceptOperations(groupId, [...sourceOperations].reverse());

        expect(state).toEqual(await source.getGroupState(groupId));
        expect(await target.getOperations(groupId)).toHaveLength(2);
        await expect(target.acceptOperations(
            '018cc251-f400-7000-8000-000000000099', sourceOperations,
        )).rejects.toThrow('another group');
        expect(await targetStorage.getGroupIds()).toEqual([groupId]);
    });

    it('requires a new invitation after reopening a disabled participant', async () => {
        const service = new GroupServiceV3(new InMemoryOperationStorageV3());
        const creator = generateKeyPair();
        const recipient = generateKeyPair();
        await service.createGroup({ groupName: 'Trip', creatorDisplayName: 'Alice', creator, groupId, creatorParticipantId: aliceId });
        await service.createParticipantSlot(groupId, creator, 'Bob', bobId);
        const issue = () => service.issueInviteForGroup(groupId, {
            actor: creator, participantId: bobId,
            joinBaseUrl: 'https://join.example', relayUrl: 'wss://relay.example/ws/v3',
            relayCipherVersion: 1 as const, relayGroupCapability: 'A'.repeat(43), groupSecret: 'B'.repeat(42) + 'A',
        });
        const old = await issue();
        await service.disableParticipantSlot(groupId, creator, bobId);
        const restored = appendCommandV3({ history: await service.getOperations(groupId), actor: creator,
            payload: { type: 'ParticipantSlotRestored', participantId: bobId } });
        await service.acceptOperations(groupId, [restored]);
        await expect(service.claimInvite(recipient, old.invite.url)).rejects.toThrow('predates');
        const current = await issue();
        await service.claimInvite(recipient, current.invite.url);
        expect((await service.getGroupState(groupId))?.participants[bobId]?.claimedRootPublicKey).toBe(recipient.publicKey);
    });

    it('lets a generic invite recipient choose one unclaimed participant slot', async () => {
        const service = new GroupServiceV3(new InMemoryOperationStorageV3());
        const creator = generateKeyPair();
        const recipient = generateKeyPair();
        const charlieId = '018cc251-f400-7000-8000-000000000006';
        await service.createGroup({
            groupName: 'Trip', creatorDisplayName: 'Alice', creator,
            groupId, creatorParticipantId: aliceId,
        });
        await service.createParticipantSlot(groupId, creator, 'Bob', bobId);
        await service.createParticipantSlot(groupId, creator, 'Charlie', charlieId);
        const invite = await service.issueInviteForGroup(groupId, {
            actor: creator,
            scope: 'any-unclaimed-slot-reusable',
            capabilityId: firstCapabilityId,
            joinBaseUrl: 'https://join.example', relayUrl: 'wss://relay.example/ws/v3',
            relayCipherVersion: 1 as const, relayGroupCapability: 'A'.repeat(43), groupSecret: 'B'.repeat(42) + 'A',
        });

        await expect(service.claimInvite(recipient, invite.invite.url)).rejects.toThrow('selected');
        await service.claimInvite(recipient, invite.invite.url, charlieId);

        const state = await service.getGroupState(groupId);
        expect(state?.participants[bobId]?.status).toBe('unclaimed');
        expect(state?.participants[charlieId]).toMatchObject({
            status: 'claimed', claimedRootPublicKey: recipient.publicKey,
        });
        expect(state?.capabilities[firstCapabilityId]).toMatchObject({
            scope: 'any-unclaimed-slot-reusable', status: 'active',
        });
    });

    it('deletes a group without retaining projected state', async () => {
        const service = new GroupServiceV3(new InMemoryOperationStorageV3());
        const creator = generateKeyPair();
        await service.createGroup({
            groupName: 'Trip', creatorDisplayName: 'Alice', creator,
            groupId, creatorParticipantId: aliceId,
        });
        await service.deleteGroup(groupId);
        expect(await service.getGroupState(groupId)).toBeNull();
        expect(await service.getGroupIds()).toEqual([]);
    });
});
