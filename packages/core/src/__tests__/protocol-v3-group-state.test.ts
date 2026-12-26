import { createDeviceIdentity, deviceKeyAgreementPublicKey } from '../identity.js';
import { describe, expect, it } from 'vitest';

import { generateKeyPair } from '../crypto.js';
import {
    deriveGroupStateV3,
    authorizeDeviceCommandV3,
    signOperationV3,
    type OperationPayloadV3,
    type SignedOperationV3,
} from '../protocol-v3/index.js';
import type { SigningKeyPair } from '../types.js';

const groupId = '018cc251-f400-7000-8000-000000000001';
const creatorId = '018cc251-f400-7000-8000-000000000002';
const guestId = '018cc251-f400-7000-8000-000000000003';

function child(parent: SignedOperationV3, payload: OperationPayloadV3, actor: SigningKeyPair) {
    return signOperationV3({
        protocolVersion: 3, signatureSuite: 'ml-dsa-65',
        groupId,
        parents: [parent.operationId],
        lamportClock: parent.lamportClock + 1,
        createdAt: parent.createdAt + 1,
        actorPublicKey: actor.publicKey,
        payload,
    }, actor.secretKey);
}

describe('protocol v3 complete group-state projection', () => {
    it('derives participants, devices, expenses, settlements, balances, and frontier', () => {
        const creator = generateKeyPair();
        const device = generateKeyPair();
        const root = signOperationV3({
            protocolVersion: 3, signatureSuite: 'ml-dsa-65',
            groupId,
            parents: [],
            lamportClock: 0,
            createdAt: 1767225600000,
            actorPublicKey: creator.publicKey,
            payload: { type: 'GroupCreated', securityVersion: 1, groupName: 'Trip', creatorParticipantId: creatorId, creatorDisplayName: 'Alice' },
        }, creator.secretKey);
        const authorization = authorizeDeviceCommandV3({ history: [root], actor: creator }, device, 'Phone', deviceKeyAgreementPublicKey(createDeviceIdentity(creator, 'Test')));
        const slot = child(authorization, {
            type: 'ParticipantSlotCreated', participantId: guestId, displayName: 'Bob',
        }, creator);
        const expense = child(slot, {
            type: 'ExpenseCreated', expenseId: '018cc251-f400-7000-8000-000000000010',
            expense: {
                description: 'Lunch', amountMinorUnits: 1000, currency: 'EUR', paidBy: creatorId,
                splits: { [creatorId]: 400, [guestId]: 600 },
            },
        }, device);
        const settlement = signOperationV3({
            protocolVersion: 3, signatureSuite: 'ml-dsa-65', groupId, parents: [expense.operationId], lamportClock: expense.lamportClock + 1,
            createdAt: 1, actorPublicKey: device.publicKey, payload: {
                type: 'SettlementCreated', settlementId: '018cc251-f400-7000-8000-000000000011',
                from: creatorId, to: guestId, amountMinorUnits: 200, currency: 'EUR',
            },
        }, device.secretKey);

        expect(() => deriveGroupStateV3([settlement, expense, slot, root, authorization])).toThrow('Payment exceeds');
        const state = deriveGroupStateV3([expense, slot, root, authorization]);

        expect(state.groupName).toBe('Trip');
        expect(state.participants[creatorId]).toMatchObject({ displayName: 'Alice', status: 'claimed' });
        expect(state.participants[guestId]).toEqual({
            participantId: guestId, displayName: 'Bob', status: 'unclaimed',
        });
        expect(state.devices[device.publicKey]).toMatchObject({ deviceName: 'Phone', status: 'active' });
        expect(Object.keys(state.expenses)).toHaveLength(1);
        expect(Object.keys(state.settlements)).toHaveLength(0);
        expect(state.balances.EUR).toEqual({ [creatorId]: 600, [guestId]: -600 });
        expect(state.frontier).toEqual([expense.operationId]);
        expect(state.operationCount).toBe(4);
    });

    it('keeps currencies in independent balance projections', () => {
        const creator = generateKeyPair();
        const device = generateKeyPair();
        const root = signOperationV3({
            protocolVersion: 3, signatureSuite: 'ml-dsa-65', groupId, parents: [], lamportClock: 0, createdAt: 1767225600000,
            actorPublicKey: creator.publicKey,
            payload: { type: 'GroupCreated', securityVersion: 1, groupName: 'Trip', creatorParticipantId: creatorId, creatorDisplayName: 'Alice' },
        }, creator.secretKey);
        const authorization = authorizeDeviceCommandV3({ history: [root], actor: creator }, device, 'Phone', deviceKeyAgreementPublicKey(createDeviceIdentity(creator, 'Test')));
        const expense = child(authorization, {
            type: 'ExpenseCreated', expenseId: '018cc251-f400-7000-8000-000000000012',
            expense: { description: 'Coffee', amountMinorUnits: 500, currency: 'USD', paidBy: creatorId, splits: { [creatorId]: 500 } },
        }, device);

        expect(deriveGroupStateV3([root, authorization, expense]).balances).toEqual({
            USD: { [creatorId]: 0 },
        });
    });
});
