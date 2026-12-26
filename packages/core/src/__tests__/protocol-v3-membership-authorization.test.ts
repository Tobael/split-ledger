import { generateReusableClaimKeyV3, signReusableClaimProofV3 } from '../protocol-v3/reusable-claim.js';
import { describe, expect, it } from 'vitest';

import { generateKeyPair, hash } from '../crypto.js';
import {
    deriveGroupStateV3,
    signOperationV3,
    validateMembershipAuthorizationV3,
    type OperationPayloadV3,
    type SignedOperationV3,
} from '../protocol-v3/index.js';
import type { SigningKeyPair } from '../types.js';

const groupId = '018cc251-f400-7000-8000-000000000001';
const creatorParticipantId = '018cc251-f400-7000-8000-000000000002';
const guestParticipantId = '018cc251-f400-7000-8000-000000000003';
const capabilityId = '018cc251-f400-7000-8000-000000000004';
const { claimSecret, proofPublicKey } = generateReusableClaimKeyV3();
const secretCommitment = hash(new Uint8Array(Buffer.from(claimSecret, 'base64url')));
function claimData(issue: SignedOperationV3, claimant: SigningKeyPair, seed = claimSecret) {
    if (issue.payload.type !== 'ClaimCapabilityIssued') throw new Error('Expected issue');
    const binding = { groupId, issueOperationId: issue.operationId, capabilityId: issue.payload.capabilityId, participantId: guestParticipantId, claimantRootPublicKey: claimant.publicKey };
    return { type: 'ParticipantSlotClaimed' as const, issueOperationId: binding.issueOperationId, capabilityId: binding.capabilityId, participantId: binding.participantId, claimantRootPublicKey: binding.claimantRootPublicKey, claimProof: signReusableClaimProofV3(binding, seed) };
}

function root(creator: SigningKeyPair): SignedOperationV3 {
    return signOperationV3({
        protocolVersion: 3, signatureSuite: 'ml-dsa-65',
        groupId,
        parents: [],
        lamportClock: 0,
        createdAt: 1767225600000,
        actorPublicKey: creator.publicKey,
        payload: { type: 'GroupCreated', securityVersion: 1, groupName: 'Trip', creatorParticipantId, creatorDisplayName: 'Alice' },
    }, creator.secretKey);
}

function child(
    parent: SignedOperationV3,
    payload: OperationPayloadV3,
    actor: SigningKeyPair,
): SignedOperationV3 {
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

function invitationHistory() {
    const creator = generateKeyPair();
    const group = root(creator);
    const slot = child(group, {
        type: 'ParticipantSlotCreated', participantId: guestParticipantId, displayName: 'Bob',
    }, creator);
    const issue = child(slot, {
        type: 'ClaimCapabilityIssued', capabilityId, scope: 'targeted', participantId: guestParticipantId, secretCommitment, proofPublicKey,
    }, creator);
    return { creator, group, slot, issue };
}

describe('protocol v3 membership authorization', () => {
    it('accepts a creator-issued targeted claim signed by its claimant', () => {
        const { group, slot, issue } = invitationHistory();
        const claimant = generateKeyPair();
        const claim = child(issue, claimData(issue, claimant), claimant);

        expect(deriveGroupStateV3([claim, slot, group, issue]).participants[guestParticipantId]?.claimedRootPublicKey).toBe(claimant.publicKey);
    });

    it('rejects participant-slot administration by a non-creator', () => {
        const creator = generateKeyPair();
        const group = root(creator);
        const stranger = generateKeyPair();
        const slot = child(group, {
            type: 'ParticipantSlotCreated', participantId: guestParticipantId, displayName: 'Bob',
        }, stranger);
        expect(() => validateMembershipAuthorizationV3([group, slot])).toThrow('Creator');
    });

    it('rejects a claim with the wrong secret', () => {
        const { group, slot, issue } = invitationHistory();
        const claimant = generateKeyPair();
        const claim = child(issue, claimData(issue, claimant, 'A'.repeat(43)), claimant);
        expect(() => validateMembershipAuthorizationV3([group, slot, issue, claim]))
            .toThrow('proof');
    });

    it('rejects a claim causally after revocation', () => {
        const { creator, group, slot, issue } = invitationHistory();
        const revoke = child(issue, { type: 'ClaimCapabilityRevoked', capabilityId }, creator);
        const claimant = generateKeyPair();
        const claim = child(revoke, claimData(issue, claimant), claimant);
        expect(() => validateMembershipAuthorizationV3([group, slot, issue, revoke, claim]))
            .toThrow('no longer active');
    });

    it('accepts concurrent valid claims and leaves deterministic ownership to projection', () => {
        const { group, slot, issue } = invitationHistory();
        const first = generateKeyPair();
        const second = generateKeyPair();
        const claims = [first, second].map((claimant) => child(issue, claimData(issue, claimant), claimant));
        const accepted = validateMembershipAuthorizationV3([group, slot, issue, ...claims]);
        const winner = claims[0].operationId < claims[1].operationId ? first : second;
        expect(deriveGroupStateV3(accepted).participants[guestParticipantId]?.claimedRootPublicKey).toBe(winner.publicKey);
    });

    it('allows the creator to reset a claim and issue a replacement capability', () => {
        const { creator, group, slot, issue } = invitationHistory();
        const claimant = generateKeyPair();
        const claim = child(issue, claimData(issue, claimant), claimant);
        const reset = child(claim, {
            type: 'ParticipantSlotReset', participantId: guestParticipantId,
            reason: 'Identity was lost',
        }, creator);
        const replacement = child(reset, {
            type: 'ClaimCapabilityIssued',
            capabilityId: '018cc251-f400-7000-8000-000000000005',
            scope: 'targeted',
            participantId: guestParticipantId, secretCommitment, proofPublicKey,
        }, creator);

        expect(validateMembershipAuthorizationV3([group, slot, issue, claim, reset, replacement]))
            .toHaveLength(6);
    });

    it('rejects an outstanding capability issued before a slot reset', () => {
        const { creator, group, slot, issue } = invitationHistory();
        const oldCapabilityId = '018cc251-f400-7000-8000-000000000006';
        const secondIssue = child(issue, {
            type: 'ClaimCapabilityIssued', capabilityId: oldCapabilityId, scope: 'targeted',
            participantId: guestParticipantId, secretCommitment, proofPublicKey,
        }, creator);
        const firstClaimant = generateKeyPair();
        const firstClaim = child(secondIssue, claimData(issue, firstClaimant), firstClaimant);
        const reset = child(firstClaim, {
            type: 'ParticipantSlotReset', participantId: guestParticipantId,
        }, creator);
        const secondClaimant = generateKeyPair();
        const staleClaim = child(reset, claimData(secondIssue, secondClaimant), secondClaimant);

        expect(() => validateMembershipAuthorizationV3([
            group, slot, issue, secondIssue, firstClaim, reset, staleClaim,
        ])).toThrow('predates');
    });
});
