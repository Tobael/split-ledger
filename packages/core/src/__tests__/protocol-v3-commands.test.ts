import { createDeviceIdentity, deviceKeyAgreementPublicKey } from '../identity.js';
import { claimReusableParticipantSlotCommandV3 } from '../protocol-v3/commands.js';
import { describe, expect, it } from 'vitest';

import { generateKeyPair, hash } from '../crypto.js';
import {
    appendCommandV3,
    authorizeDeviceCommandV3,
    correctExpenseCommandV3,
    createExpenseCommandV3,
    createGroupCommandV3,
    createParticipantSlotCommandV3,
    deriveGroupStateV3,
    issueEncryptedInviteCommandV3,
    parseInviteV3,
    voidExpenseCommandV3,
} from '../protocol-v3/index.js';

const groupId = '018cc251-f400-7000-8000-000000000001';
const creatorId = '018cc251-f400-7000-8000-000000000002';
const firstGuestId = '018cc251-f400-7000-8000-000000000003';
const secondGuestId = '018cc251-f400-7000-8000-000000000004';

describe('protocol v3 command builders', () => {
    it('creates a signed group with its authorization policy in history', () => {
        const creator = generateKeyPair();
        const root = createGroupCommandV3({
            groupName: 'Trip', creatorDisplayName: 'Alice', creator,
            groupId, creatorParticipantId: creatorId, expenseEditPolicy: 'creator-only',
            createdAt: 1767225600000,
        });
        expect(root.payload).toMatchObject({
            type: 'GroupCreated', expenseEditPolicy: 'creator-only',
        });
        expect(deriveGroupStateV3([root]).groupId).toBe(groupId);
    });

    it('merges every current frontier head into the next command', () => {
        const creator = generateKeyPair();
        const root = createGroupCommandV3({
            groupName: 'Trip', creatorDisplayName: 'Alice', creator, groupId,
            creatorParticipantId: creatorId, createdAt: 1767225600000,
        });
        const first = appendCommandV3({
            history: [root], actor: creator, createdAt: 1767225600001,
            payload: { type: 'ParticipantSlotCreated', participantId: firstGuestId, displayName: 'Bob' },
        });
        const second = appendCommandV3({
            history: [root], actor: creator, createdAt: 1767225600001,
            payload: { type: 'ParticipantSlotCreated', participantId: secondGuestId, displayName: 'Carol' },
        });
        const merged = appendCommandV3({
            history: [second, root, first], actor: creator, createdAt: 1767225600002,
            payload: { type: 'ParticipantSlotRenamed', participantId: firstGuestId, displayName: 'Bobby' },
        });
        expect(merged.parents).toEqual([first.operationId, second.operationId].sort());
        expect(merged.lamportClock).toBe(2);
    });

    it('issues a secret-backed capability and completes its targeted claim', () => {
        const creator = generateKeyPair();
        const claimant = generateKeyPair();
        const root = createGroupCommandV3({
            groupName: 'Trip', creatorDisplayName: 'Alice', creator, groupId,
            creatorParticipantId: creatorId, createdAt: 1767225600000,
        });
        const slot = createParticipantSlotCommandV3(
            { history: [root], actor: creator, createdAt: 1767225600001 },
            'Bob',
            firstGuestId,
        );
        const issued = issueEncryptedInviteCommandV3({
            joinBaseUrl: 'https://join.example', relayUrl: 'wss://relay.example/ws/v3', relayCipherVersion: 1,
            relayGroupCapability: 'A'.repeat(43), groupSecret: 'A'.repeat(43),
            history: [root, slot], actor: creator,
            capabilityId: '018cc251-f400-7000-8000-000000000005',
            participantId: firstGuestId, createdAt: 1767225600002,
        });
        const decoded = new Uint8Array(Buffer.from(
            issued.claimSecret.replace(/-/g, '+').replace(/_/g, '/'),
            'base64',
        ));
        expect(issued.claimSecret).toMatch(/^[A-Za-z0-9_-]{43}$/);
        expect(issued.operation.payload).toMatchObject({ secretCommitment: hash(decoded) });

        const claim = claimReusableParticipantSlotCommandV3(
            { history: [root, slot, issued.operation], actor: claimant }, parseInviteV3(issued.invite.url), firstGuestId,
        );
        expect(deriveGroupStateV3([root, slot, issued.operation, claim])
            .participants[firstGuestId]?.claimedRootPublicKey).toBe(claimant.publicKey);
    });

    it('does not return an unauthorized command', () => {
        const creator = generateKeyPair();
        const stranger = generateKeyPair();
        const root = createGroupCommandV3({
            groupName: 'Trip', creatorDisplayName: 'Alice', creator, groupId,
            creatorParticipantId: creatorId,
        });
        expect(() => appendCommandV3({
            history: [root], actor: stranger,
            payload: { type: 'ParticipantSlotCreated', participantId: firstGuestId, displayName: 'Bob' },
        })).toThrow('Creator');
    });

    it('builds the device expense, correction, and void lifecycle', () => {
        const creator = generateKeyPair();
        const device = generateKeyPair();
        const root = createGroupCommandV3({
            groupName: 'Trip', creatorDisplayName: 'Alice', creator, groupId,
            creatorParticipantId: creatorId, createdAt: 1767225600000,
        });
        const authorization = authorizeDeviceCommandV3(
            { history: [root], actor: creator, createdAt: 1767225600001 },
            device,
            'Phone', deviceKeyAgreementPublicKey(createDeviceIdentity(creator, 'Test')),
        );
        const expense = createExpenseCommandV3(
            { history: [root, authorization], actor: device, createdAt: 1767225600002 },
            { description: 'Lunch', amountMinorUnits: 1000, currency: 'EUR', paidBy: creatorId, splits: { [creatorId]: 1000 } },
            '018cc251-f400-7000-8000-000000000010',
        );
        const correction = correctExpenseCommandV3(
            { history: [root, authorization, expense], actor: device, createdAt: 1767225600003 },
            '018cc251-f400-7000-8000-000000000010',
            { description: 'Lunch with tip', amountMinorUnits: 1200, currency: 'EUR', paidBy: creatorId, splits: { [creatorId]: 1200 } },
            'Added tip',
        );
        const voidOperation = voidExpenseCommandV3(
            { history: [root, authorization, expense, correction], actor: device, createdAt: 1767225600004 },
            '018cc251-f400-7000-8000-000000000010',
            'Duplicate',
        );

        const correctedState = deriveGroupStateV3([root, authorization, expense, correction]);
        expect(correctedState.expenses['018cc251-f400-7000-8000-000000000010']).toMatchObject({
            createdAt: expense.createdAt, effectiveOperationId: correction.operationId,
        });
        const state = deriveGroupStateV3([root, authorization, expense, correction, voidOperation]);
        expect(state.expenses['018cc251-f400-7000-8000-000000000010']?.status).toBe('void');
        expect(state.balances).toEqual({});
    });

    it('issues one encrypted invite bound to its signed capability operation', () => {
        const creator = generateKeyPair();
        const root = createGroupCommandV3({
            groupName: 'Trip', creatorDisplayName: 'Alice', creator, groupId,
            creatorParticipantId: creatorId,
        });
        const slot = createParticipantSlotCommandV3(
            { history: [root], actor: creator }, 'Bob', firstGuestId,
        );
        const issued = issueEncryptedInviteCommandV3({
            history: [root, slot],
            actor: creator,
            participantId: firstGuestId,
            capabilityId: '018cc251-f400-7000-8000-000000000005',
            joinBaseUrl: 'https://join.example',
            relayUrl: 'wss://relay.example/sync',
            relayCipherVersion: 1 as const, relayGroupCapability: 'A'.repeat(43),
            groupSecret: 'B'.repeat(42) + 'A',
        });
        expect(parseInviteV3(issued.invite.url)).toMatchObject({
            groupId,
            participantId: firstGuestId,
            capabilityId: '018cc251-f400-7000-8000-000000000005',
            claimSecret: issued.claimSecret,
            issueOperationId: issued.operation.operationId,
        });
    });
});
