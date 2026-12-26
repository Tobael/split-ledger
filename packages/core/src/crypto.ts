// =============================================================================
// Fair Money — Cryptographic Service
// =============================================================================
//
// Signing and hashing through the Noble cryptographic libraries.
// No platform storage or network I/O — suitable for all platforms.
//

import { sha512, sha256 } from '@noble/hashes/sha2';
import { bytesToHex, randomBytes } from '@noble/hashes/utils';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import canonicalizeJson from 'canonicalize';
import { decodeBase64Url, encodeBase64Url } from './encoding.js';
import { z } from 'zod';

import type {
    SigningKeyPair,
    Hash,
    PublicKey,
    SecretKey,
    Signature,
} from './types.js';

// =============================================================================
// Key Generation
// =============================================================================

const ML_DSA_PREFIX = 'ml-dsa-65:';

function mlDsaEncoding(length: number) {
    const characters = Math.ceil(length * 4 / 3);
    // The final character must have zero unused bits in unpadded base64url.
    const tail = ['[A-Za-z0-9_-]', '[AQgw]', '[AEIMQUYcgkosw048]'][length % 3];
    return z.string().length(ML_DSA_PREFIX.length + characters)
        .regex(new RegExp(`^${ML_DSA_PREFIX}[A-Za-z0-9_-]{${characters - 1}}${tail}$`));
}

export const signingPublicKeySchema = mlDsaEncoding(1952);
export const signingSecretKeySchema = mlDsaEncoding(32);
export const signingSignatureSchema = mlDsaEncoding(3309);

/** Generate an ML-DSA-65 signing key pair with platform cryptographic randomness. */
export function generateKeyPair(): SigningKeyPair {
    const seed = randomBytes(32);
    const { publicKey, secretKey } = ml_dsa65.keygen(seed);
    try {
        return {
            publicKey: (ML_DSA_PREFIX + encodeBase64Url(publicKey)) as PublicKey,
            secretKey: (ML_DSA_PREFIX + encodeBase64Url(seed)) as SecretKey,
        };
    } finally {
        secretKey.fill(0);
        seed.fill(0);
    }
}

/** Check persisted key material by deriving its public key. */
export function signingKeyPairMatches(pair: SigningKeyPair): boolean {
    try {
        signingPublicKeySchema.parse(pair.publicKey);
        signingSecretKeySchema.parse(pair.secretKey);
        const seed = decodeBase64Url(pair.secretKey.slice(ML_DSA_PREFIX.length));
        const derived = ml_dsa65.keygen(seed);
        try {
            return ML_DSA_PREFIX + encodeBase64Url(derived.publicKey) === pair.publicKey;
        } finally {
            seed.fill(0);
            derived.secretKey.fill(0);
        }
    } catch { return false; }
}

/** Generate cryptographically secure random bytes on every supported host. */
export function generateRandomBytes(length: number): Uint8Array {
    return randomBytes(length);
}

// =============================================================================
// Signing & Verification
// =============================================================================

/** Sign a message using an ML-DSA-65 seed. */
export function sign(message: Uint8Array, secretKey: SecretKey): Signature {
    signingSecretKeySchema.parse(secretKey);
    const seed = decodeBase64Url(secretKey.slice(ML_DSA_PREFIX.length));
    const pair = ml_dsa65.keygen(seed);
    try {
        return (ML_DSA_PREFIX + encodeBase64Url(ml_dsa65.sign(message, pair.secretKey))) as Signature;
    } finally {
        seed.fill(0);
        pair.secretKey.fill(0);
    }
}

// Projections repeatedly verify immutable retained histories. Cache only successful
// ML-DSA verifications using a bounded SHA-512 fingerprint of all three inputs;
// neither plaintext messages nor key material is retained by the cache.
const verifiedSignatures = new Set<string>();
const MAX_VERIFIED_SIGNATURES = 2048;

/** Verify a signature with its explicitly selected key suite. */
export function verify(
    message: Uint8Array,
    signature: Signature,
    publicKey: PublicKey,
): boolean {
    try {
        signingPublicKeySchema.parse(publicKey);
        signingSignatureSchema.parse(signature);
        const fingerprint = bytesToHex(sha512.create()
            .update(new TextEncoder().encode(JSON.stringify([publicKey, signature])))
            .update(message).digest());
        if (verifiedSignatures.has(fingerprint)) return true;
        const valid = ml_dsa65.verify(
            decodeBase64Url(signature.slice(ML_DSA_PREFIX.length)),
            message,
            decodeBase64Url(publicKey.slice(ML_DSA_PREFIX.length)),
        );
        if (valid) {
            if (verifiedSignatures.size >= MAX_VERIFIED_SIGNATURES) {
                verifiedSignatures.delete(verifiedSignatures.values().next().value!);
            }
            verifiedSignatures.add(fingerprint);
        }
        return valid;
    } catch {
        return false;
    }
}

// =============================================================================
// Hashing
// =============================================================================

/**
 * SHA-256 hash, returned as hex-encoded Hash.
 */
export function hash(data: Uint8Array): Hash {
    return bytesToHex(sha256(data)) as Hash;
}

// =============================================================================
// Canonical Serialization
// =============================================================================

/**
 * Deterministic JSON serialization (RFC 8785 — JCS).
 * Returns UTF-8 bytes suitable for hashing or signing.
 */
export function canonicalize(obj: unknown): Uint8Array {
    const json = canonicalizeJson(obj);
    if (json === undefined) {
        throw new Error('Cannot canonicalize undefined');
    }
    return new TextEncoder().encode(json);
}
