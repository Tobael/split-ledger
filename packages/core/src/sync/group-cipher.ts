// =============================================================================
// Fair Money — Group Cipher (HKDF + AES-256-GCM)
// =============================================================================
//
// Encrypts/decrypts ledger entries for relay storage.
// Relay cannot read entry contents — only group members can.
//

import { gcm } from '@noble/ciphers/aes';
import { randomBytes } from '@noble/ciphers/webcrypto';
import { hkdf } from '@noble/hashes/hkdf';
import { sha256 } from '@noble/hashes/sha2';
import { decodeBase64Url } from '../encoding.js';
import { groupAccessV3Schema, type GroupAccessV3 } from '../protocol-v3/storage.js';

const VERSIONED_INFO = new TextEncoder().encode('fair-money:v3:relay-cipher:1:aes-256-gcm');
const KEY_LENGTH = 32; // AES-256
const NONCE_LENGTH = 12; // GCM standard

/**
 * Encrypt a serialized ledger entry for relay storage.
 * Format: [12-byte nonce][ciphertext + 16-byte auth tag]
 */
export function encryptForRelay(plaintext: Uint8Array, groupKey: Uint8Array, aad?: Uint8Array): Uint8Array {
    const nonce = randomBytes(NONCE_LENGTH);
    const cipher = gcm(groupKey, nonce, aad);
    const ciphertext = cipher.encrypt(plaintext);

    // Prepend nonce
    const result = new Uint8Array(NONCE_LENGTH + ciphertext.length);
    result.set(nonce, 0);
    result.set(ciphertext, NONCE_LENGTH);
    return result;
}

/**
 * Decrypt a relay-stored encrypted entry.
 * Expects format: [12-byte nonce][ciphertext + 16-byte auth tag]
 * Throws if decryption fails (wrong key, tampered data).
 */
export function decryptFromRelay(encrypted: Uint8Array, groupKey: Uint8Array, aad?: Uint8Array): Uint8Array {
    if (encrypted.length < NONCE_LENGTH + 16) {
        throw new Error('Encrypted data too short');
    }

    const nonce = encrypted.slice(0, NONCE_LENGTH);
    const ciphertext = encrypted.slice(NONCE_LENGTH);
    const cipher = gcm(groupKey, nonce, aad);
    return cipher.decrypt(ciphertext);
}

/** Select the envelope format from locally retained group access, never from untrusted ciphertext. */
export function createRecordCipher(access: GroupAccessV3) {
    const parsed = groupAccessV3Schema.parse(access);
    const secret = decodeBase64Url(parsed.groupSecret);
    const version = parsed.relayCipherVersion;
    const namespace = version === 2 ? `${parsed.groupId}:${parsed.keyEpoch}:${parsed.relayNamespaceId}:${parsed.rotationOperationId}` : parsed.groupId;
    const info = version === 2 ? new TextEncoder().encode('fair-money:v3:relay-cipher:2:aes-256-gcm') : VERSIONED_INFO;
    const key = hkdf(sha256, secret, new TextEncoder().encode(namespace), info, KEY_LENGTH);
    const context = (operationId: string) => {
        if (!/^[0-9a-f]{64}$/.test(operationId)) throw new Error('Invalid relay record ID');
        return new TextEncoder().encode(`fair-money:v3:relay-cipher:${version}:${namespace}:${operationId}`);
    };
    return {
        encrypt(plaintext: Uint8Array, operationId: string): Uint8Array {
            const ciphertext = encryptForRelay(plaintext, key, context(operationId));
            const envelope = new Uint8Array(ciphertext.length + 1);
            envelope[0] = version;
            envelope.set(ciphertext, 1);
            return envelope;
        },
        decrypt(envelope: Uint8Array, operationId: string): Uint8Array {
            if (envelope[0] !== version) throw new Error('Unsupported relay cipher version');
            return decryptFromRelay(envelope.subarray(1), key, context(operationId));
        },
    };
}
