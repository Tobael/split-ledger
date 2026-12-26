import { describe, expect, it } from 'vitest';

import {
    signOperationV3,
    unsignedOperationV3Schema,
    verifyOperationV3,
    type UnsignedOperationV3,
} from '../protocol-v3/index.js';
import type { SecretKey } from '../types.js';
import { generateKeyPair, hash, canonicalize } from '../crypto.js';

const { secretKey, publicKey } = generateKeyPair();

const rootOperation: UnsignedOperationV3 = {
    protocolVersion: 3, signatureSuite: 'ml-dsa-65',
    groupId: '018cc251-f400-7000-8000-000000000001',
    parents: [],
    lamportClock: 0,
    createdAt: 1767225600000,
    actorPublicKey: publicKey,
    payload: {
        type: 'GroupCreated',
        securityVersion: 1,
        groupName: 'Ski Trip',
        creatorParticipantId: '018cc251-f400-7000-8000-000000000002',
        creatorDisplayName: 'Alice',
    },
};

describe('protocol v3 signed operations', () => {
    it('signs and verifies a root operation', () => {
        const signed = signOperationV3(rootOperation, secretKey);
        expect(signed.operationId).toBe(hash(canonicalize(rootOperation)));
        expect(verifyOperationV3(signed)).toEqual(signed);
    });

    it('rejects retired protocol versions and untagged signing credentials', () => {
        const signed = signOperationV3(rootOperation, secretKey);
        expect(() => verifyOperationV3({ ...signed, protocolVersion: 2 })).toThrow();
        expect(() => verifyOperationV3({ ...signed, actorPublicKey: '0'.repeat(64) })).toThrow();
        expect(() => verifyOperationV3({ ...signed, signature: '0'.repeat(128) })).toThrow();
    });

    it('rejects content changed after signing', () => {
        const signed = signOperationV3(rootOperation, secretKey);
        expect(() => verifyOperationV3({
            ...signed,
            payload: { ...signed.payload, groupName: 'Changed' },
        })).toThrow('operation ID does not match');
    });

    it('rejects unknown signed fields', () => {
        const signed = signOperationV3(rootOperation, secretKey);
        expect(() => verifyOperationV3({ ...signed, futureField: true })).toThrow();
    });

    it('authenticates the ML-DSA suite and the complete canonical operation', () => {
        const key = generateKeyPair();
        const operation = { ...rootOperation, actorPublicKey: key.publicKey, signatureSuite: 'ml-dsa-65' as const };
        const signed = signOperationV3(operation, key.secretKey);
        expect(signed.signatureSuite).toBe('ml-dsa-65');
        expect(verifyOperationV3(signed).operationId).toBe(signed.operationId);
        expect(() => verifyOperationV3({ ...signed, signatureSuite: undefined })).toThrow();
        const altered = { ...operation, payload: { ...operation.payload, groupName: 'Altered' } };
        expect(() => verifyOperationV3({ ...altered, operationId: hash(canonicalize(altered)), signature: signed.signature }))
            .toThrow('signature is invalid');
        expect(() => signOperationV3(operation, '0'.repeat(64) as SecretKey)).toThrow();
    });

    it('rejects duplicate or unsorted frontier parents', () => {
        const base = {
            ...rootOperation,
            parents: ['b'.repeat(64), 'a'.repeat(64)],
            lamportClock: 1,
            payload: {
                type: 'ParticipantSlotCreated' as const,
                participantId: '018cc251-f400-7000-8000-000000000003',
                displayName: 'Bob',
            },
        };

        expect(() => unsignedOperationV3Schema.parse(base)).toThrow();
        expect(() => unsignedOperationV3Schema.parse({
            ...base,
            parents: ['a'.repeat(64), 'a'.repeat(64)],
        })).toThrow();
    });

    it('rejects a non-root operation with an empty frontier', () => {
        expect(() => unsignedOperationV3Schema.parse({
            ...rootOperation,
            payload: {
                type: 'ParticipantSlotCreated',
                participantId: '018cc251-f400-7000-8000-000000000003',
                displayName: 'Bob',
            },
        })).toThrow();
    });
});
