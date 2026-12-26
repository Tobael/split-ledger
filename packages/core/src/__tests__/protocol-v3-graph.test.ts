import { describe, expect, it } from 'vitest';

import {
    signOperationV3,
    validateOperationGraphV3,
    type SignedOperationV3,
    type UnsignedOperationV3,
} from '../protocol-v3/index.js';
import { generateKeyPair } from '../crypto.js';
const { secretKey, publicKey: actorPublicKey } = generateKeyPair();

function createRoot(groupId = '018cc251-f400-7000-8000-000000000001'): SignedOperationV3 {
    return signOperationV3({
        protocolVersion: 3, signatureSuite: 'ml-dsa-65',
        groupId,
        parents: [],
        lamportClock: 0,
        createdAt: 1767225600000,
        actorPublicKey,
        payload: { type: 'GroupCreated', securityVersion: 1, groupName: 'Trip', creatorParticipantId: '018cc251-f400-7000-8000-000000000002', creatorDisplayName: 'Alice' },
    }, secretKey);
}

function createChild(root: SignedOperationV3, clock = 1, parentId = root.operationId): SignedOperationV3 {
    const operation: UnsignedOperationV3 = {
        protocolVersion: 3, signatureSuite: 'ml-dsa-65',
        groupId: root.groupId,
        parents: [parentId],
        lamportClock: clock,
        createdAt: 1767225600001,
        actorPublicKey,
        payload: { type: 'ParticipantSlotCreated', participantId: '018cc251-f400-7000-8000-000000000003', displayName: 'Bob' },
    };
    return signOperationV3(operation, secretKey);
}

describe('protocol v3 operation graph', () => {
    it('accepts input in any order and returns deterministic replay order', () => {
        const root = createRoot();
        const child = createChild(root);
        expect(validateOperationGraphV3([child, root]).map(({ operationId }) => operationId))
            .toEqual([root.operationId, child.operationId]);
    });

    it('rejects duplicate operations', () => {
        const root = createRoot();
        expect(() => validateOperationGraphV3([root, root])).toThrow('Duplicate');
    });

    it('rejects a missing parent', () => {
        const root = createRoot();
        const child = createChild(root, 1, 'f'.repeat(64));
        expect(() => validateOperationGraphV3([root, child])).toThrow('Missing');
    });

    it('rejects an incorrect Lamport clock even when correctly signed', () => {
        const root = createRoot();
        expect(() => validateOperationGraphV3([root, createChild(root, 2)])).toThrow('Lamport');
    });

    it('rejects multiple roots', () => {
        expect(() => validateOperationGraphV3([
            createRoot(),
            createRoot('018cc251-f400-7000-8000-000000000099'),
        ])).toThrow('exactly one');
    });
});
