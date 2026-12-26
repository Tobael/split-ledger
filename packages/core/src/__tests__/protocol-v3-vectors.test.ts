import { readFile } from 'node:fs/promises';

import { describe, expect, it } from 'vitest';

import { canonicalize, hash, verify } from '../crypto.js';
import { encodeBase64Url } from '../encoding.js';
import { encodeInvitePayload } from '../protocol-v3/invite-cbor.js';
import { reusableClaimProofMessageV3, reusableClaimSeedMatchesKeyV3, verifyReusableClaimProofV3 } from '../protocol-v3/reusable-claim.js';
import { createRecordCipher } from '../sync/group-cipher.js';
import {
    projectExpensesV3,
    parseInviteV3,
    verifyOperationV3,
    type ProjectionOperationV3,
} from '../protocol-v3/index.js';

interface ProjectionCase {
    name: string;
    projection: 'expense';
    operations: ProjectionOperationV3[];
    expected: Record<string, unknown>;
}

interface ProjectionVectors {
    cases: ProjectionCase[];
}

const projectionVectorUrl = new URL(
    '../../../../docs/protocol/v3/projection-vectors.json',
    import.meta.url,
);

describe('protocol vectors', () => {
    it('verifies the published canonical root-operation vector', async () => {
        const vector = JSON.parse(await readFile(new URL('../../../../docs/protocol/v3/test-vectors.json', import.meta.url), 'utf8'));
        const canonical = canonicalize(vector.unsignedOperation);
        expect(new TextDecoder().decode(canonical)).toBe(vector.canonicalUtf8);
        expect(hash(canonical)).toBe(vector.operationId);
        expect(verify(new TextEncoder().encode(vector.signingMessage), vector.signature, vector.unsignedOperation.actorPublicKey)).toBe(true);
        expect(verifyOperationV3({ ...vector.unsignedOperation, operationId: vector.operationId, signature: vector.signature }).operationId).toBe(vector.operationId);
    });

    it('reproduces every deterministic projection vector', async () => {
        const vectors = JSON.parse(
            await readFile(projectionVectorUrl, 'utf8'),
        ) as ProjectionVectors;

        for (const testCase of vectors.cases) {
            const actual = [...projectExpensesV3(testCase.operations).values()][0];
            expect(actual, testCase.name).toEqual(testCase.expected);
        }
    });

    it('matches the published compact invite, relay envelope, and ML-DSA operation fixtures', async () => {
        const fixture = JSON.parse(await readFile(new URL('../../../../docs/protocol/v3/crypto-agility-vectors.json', import.meta.url), 'utf8'));
        const invite = fixture.compactInvite;
        expect(Buffer.from(encodeInvitePayload(invite.payload)).toString('hex') === invite.plaintextHex).toBe(true);
        const key = encodeBase64Url(Buffer.from(invite.keyHex, 'hex'));
        expect(parseInviteV3(`${invite.token}#key=${key}`)).toEqual(invite.payload);
        const reusable = fixture.reusableInvite;
        expect(Buffer.from(encodeInvitePayload(reusable.payload)).toString('hex') === reusable.plaintextHex).toBe(true);
        const reusableKey = encodeBase64Url(Buffer.from(reusable.keyHex, 'hex'));
        expect(parseInviteV3(`${reusable.token}#key=${reusableKey}`)).toEqual(reusable.payload);
        const proof = fixture.reusableClaimProof;
        expect(new TextDecoder().decode(reusableClaimProofMessageV3(proof.binding))).toBe(proof.canonicalMessage);
        expect(reusableClaimSeedMatchesKeyV3(reusable.payload.claimSecret, proof.proofPublicKey)).toBe(true);
        expect(verifyReusableClaimProofV3(proof.binding, proof.proof, proof.proofPublicKey)).toBe(true);
        const relay = fixture.relayEnvelope;
        const cipher = createRecordCipher(relay.access);
        expect(Buffer.from(cipher.decrypt(Buffer.from(relay.ciphertextHex, 'hex'), relay.operationId)).toString('hex') === relay.plaintextHex).toBe(true);
        const signed = fixture.mlDsaOperation.operation;
        expect(verifyOperationV3(signed).operationId).toBe(signed.operationId);
    });
});
