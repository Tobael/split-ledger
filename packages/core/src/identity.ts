import { generateKeyPair, generateRandomBytes, signingKeyPairMatches, signingPublicKeySchema, signingSecretKeySchema } from './crypto.js';
import { z } from 'zod';
import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';
import { decodeBase64Url, encodeBase64Url } from './encoding.js';
import type { DeviceIdentity, SigningKeyPair, RootIdentity } from './types.js';

export function createRootIdentity(displayName: string): RootIdentity {
    return { rootKeyPair: generateKeyPair(), displayName, createdAt: Date.now() };
}

const keyAgreementPrefix = 'ml-kem-768:';
const seedSchema = z.string().regex(/^ml-kem-768:[A-Za-z0-9_-]{85}[AQgw]$/);
export const keyAgreementPublicKeySchema = z.string().regex(/^ml-kem-768:[A-Za-z0-9_-]{1578}[AEIMQUYcgkosw048]$/).refine(value => {
    // FIPS 203 canonical encoding requires every packed 12-bit coefficient
    // of the three public polynomials to be below q = 3329.
    let bytes: Uint8Array;
    try { bytes = decodeBase64Url(value.slice(keyAgreementPrefix.length)); }
    catch { return false; }
    if (bytes.length !== 1184) return false;
    for (let offset = 0; offset < 1152; offset += 3) {
        const first = bytes[offset]! | ((bytes[offset + 1]! & 15) << 8);
        const second = (bytes[offset + 1]! >> 4) | (bytes[offset + 2]! << 4);
        if (first >= 3329 || second >= 3329) return false;
    }
    return true;
}, 'Invalid ML-KEM public key encoding');

export function deviceKeyAgreementPublicKey(device: DeviceIdentity): string {
    const seed = decodeBase64Url(seedSchema.parse(device.keyAgreementSeed).slice(keyAgreementPrefix.length));
    const keyPair = ml_kem768.keygen(seed);
    try {
        return keyAgreementPublicKeySchema.parse(keyAgreementPrefix + encodeBase64Url(keyPair.publicKey));
    } finally {
        seed.fill(0);
        keyPair.secretKey.fill(0);
    }
}

export function createDeviceIdentity(rootKeyPair: SigningKeyPair, deviceName: string): DeviceIdentity {
    const deviceKeyPair = generateKeyPair();
    const seed = generateRandomBytes(64);
    try {
        return {
            deviceKeyPair,
            rootPublicKey: rootKeyPair.publicKey,
            deviceName,
            keyAgreementSeed: keyAgreementPrefix + encodeBase64Url(seed),
        };
    } finally { seed.fill(0); }
}

export const identityKeyPairSchema = z.object({ publicKey: signingPublicKeySchema, secretKey: signingSecretKeySchema }).strict().superRefine((value, context) => {
    if (!signingKeyPairMatches(value as SigningKeyPair)) {
        context.addIssue({ code: z.ZodIssueCode.custom, message: 'Identity key pair does not match' });
    }
});
export const rootIdentitySchema = z.object({
    rootKeyPair: identityKeyPairSchema,
    displayName: z.string().trim().min(1).max(100),
    createdAt: z.number().int().positive().safe(),
}).strict();
export const deviceIdentitySchema = z.object({
    deviceKeyPair: identityKeyPairSchema,
    keyAgreementSeed: seedSchema,
    rootPublicKey: signingPublicKeySchema,
    deviceName: z.string().trim().min(1).max(100),
}).strict();
