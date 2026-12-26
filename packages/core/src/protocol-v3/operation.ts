import { canonicalize, hash, sign, verify } from '../crypto.js';
import type { PublicKey, SecretKey, Signature } from '../types.js';
import {
    signedOperationV3Schema,
    unsignedOperationV3Schema,
    type SignedOperationV3,
    type UnsignedOperationV3,
} from './schemas.js';

export function computeOperationIdV3(operation: UnsignedOperationV3): string {
    return hash(canonicalize(unsignedOperationV3Schema.parse(operation)));
}

function signingMessage(operation: UnsignedOperationV3): Uint8Array {
    // ML-DSA-65 signs the canonical operation itself rather than a SHA-256 prehash.
    const prefix = new TextEncoder().encode(`fair-money:v3:operation:${operation.signatureSuite}:`);
    const body = canonicalize(operation);
    const message = new Uint8Array(prefix.length + body.length);
    message.set(prefix);
    message.set(body, prefix.length);
    return message;
}

export function signOperationV3(
    operation: UnsignedOperationV3,
    secretKey: SecretKey,
): SignedOperationV3 {
    const parsed = unsignedOperationV3Schema.parse(operation);
    const operationId = computeOperationIdV3(parsed);
    return signedOperationV3Schema.parse({
        ...parsed,
        operationId,
        signature: sign(signingMessage(parsed), secretKey),
    });
}

export function verifyOperationV3(value: unknown): SignedOperationV3 {
    const signed = signedOperationV3Schema.parse(value);
    const { operationId, signature, ...unsignedValue } = signed;
    const unsigned = unsignedOperationV3Schema.parse(unsignedValue);
    const computedId = computeOperationIdV3(unsigned);
    if (computedId !== operationId) {
        throw new Error('Protocol v3 operation ID does not match canonical content');
    }
    if (!verify(
        signingMessage(unsigned),
        signature as Signature,
        signed.actorPublicKey as PublicKey,
    )) {
        throw new Error('Protocol v3 operation signature is invalid');
    }
    return signed;
}
