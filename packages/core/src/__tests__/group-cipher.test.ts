// =============================================================================
// Group Cipher Unit Tests
// =============================================================================

import { describe, it, expect } from 'vitest';
import {
    createRecordCipher,
} from '../sync/group-cipher.js';
import type { GroupId } from '../types.js';
import { encodeBase64Url } from '../encoding.js';

describe('GroupCipher', () => {
    const sharedSecret = new Uint8Array(32).fill(0xab);
    const groupId = '550e8400-e29b-41d4-a716-446655440000' as GroupId;

    it('uses the pinned relay cipher version and authenticates the record context', () => {
        const access = {
            groupId, relayUrl: 'wss://relay.example/ws/v3',
            groupSecret: encodeBase64Url(sharedSecret), relayCipherVersion: 1 as const, relayGroupCapability: 'A'.repeat(43),
        };
        const plaintext = new TextEncoder().encode('test record');
        const operationId = 'a'.repeat(64);
        const versionedAccess = access;
        const cipher = createRecordCipher(versionedAccess);
        const encrypted = cipher.encrypt(plaintext, operationId);
        expect(encrypted[0]).toBe(1);
        expect(cipher.decrypt(encrypted, operationId)).toEqual(plaintext);
        expect(() => cipher.decrypt(encrypted, 'b'.repeat(64))).toThrow();
        expect(() => createRecordCipher({ ...versionedAccess, groupId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' }).decrypt(encrypted, operationId)).toThrow();
        expect(() => cipher.decrypt(encrypted.subarray(1), operationId)).toThrow();
        expect(() => createRecordCipher({ ...access, relayCipherVersion: undefined } as unknown as typeof access)).toThrow();
    });

});
