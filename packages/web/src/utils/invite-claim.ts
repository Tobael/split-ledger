import {
    claimPredatesResetV3, deriveGroupStateV3, hash, InviteParseError, reusableClaimSeedMatchesKeyV3, type GroupServiceV3, type InvitePayloadV3,
    type ParticipantStateV3, type SignedOperationV3, type SigningKeyPair,
} from '@fair-money/core';

export type InviteJoinFailure = 'waitingForMember' | 'inviteConsumed' | 'inviteRevoked' | 'participantUnavailable' | 'noOpenSlots' | 'deviceRevoked';

export class InviteJoinError extends Error {
    readonly reason: InviteJoinFailure;

    constructor(reason: InviteJoinFailure) {
        super(reason);
        this.reason = reason;
    }
}

export type InvitePreview =
    | { status: 'ready'; groupName: string; participants: ParticipantStateV3[] }
    | { status: 'already-member'; groupName: string; participant: ParticipantStateV3 };

/** Inspect the signed capability and current slot state before offering a claim. */
export function inspectInviteClaim(
    history: readonly SignedOperationV3[], invite: InvitePayloadV3, rootPublicKey: string,
): InvitePreview {
    const issue = history.find(({ operationId }) => operationId === invite.issueOperationId);
    if (!issue) throw new InviteJoinError('waitingForMember');
    const payload = issue.payload;
    const secretBytes = Uint8Array.from(atob(invite.claimSecret.replace(/-/g, '+').replace(/_/g, '/')), (character) => character.charCodeAt(0));
    if (issue.groupId !== invite.groupId || payload.type !== 'ClaimCapabilityIssued'
        || payload.capabilityId !== invite.capabilityId || payload.scope !== invite.scope
        || payload.participantId !== invite.participantId
        || payload.secretCommitment !== hash(secretBytes)
        || !reusableClaimSeedMatchesKeyV3(invite.claimSecret, payload.proofPublicKey)) {
        throw new InviteParseError('invalid');
    }
    const state = deriveGroupStateV3(history);
    const participants = Object.values(state.participants);
    const existing = participants.find(({ status, claimedRootPublicKey }) => status === 'claimed' && claimedRootPublicKey === rootPublicKey);
    if (existing) return { status: 'already-member', groupName: state.groupName, participant: existing };

    // The full causal history can contain an unsuccessful concurrent claim. It
    // still ends the capability for subsequent operations under v3 authorization.
    if (state.capabilities[invite.capabilityId]?.status === 'revoked' || history.some(({ payload }) => payload.type === 'ClaimCapabilityRevoked' && payload.capabilityId === invite.capabilityId)) {
        throw new InviteJoinError('inviteRevoked');
    }
    const reusable = invite.scope === 'any-unclaimed-slot-reusable';
    if (!reusable && state.capabilities[invite.capabilityId]?.status === 'consumed') {
        throw new InviteJoinError('inviteConsumed');
    }
    const available = participants.filter(({ participantId, status }) => status === 'unclaimed'
        && (invite.scope !== 'targeted' || participantId === invite.participantId)
        && !history.some((operation) => (operation.payload.type === 'ParticipantSlotReset' || operation.payload.type === 'ParticipantSlotRestored')
            && operation.payload.participantId === participantId
            && claimPredatesResetV3(issue, operation, history)));
    if (!available.length) throw new InviteJoinError(reusable ? 'noOpenSlots' : 'participantUnavailable');
    return { status: 'ready', groupName: state.groupName, participants: available };
}

/** Retry after a persisted claim without consuming a second capability or reusing a revoked device key. */
export async function completeInviteClaim(
    service: GroupServiceV3, invite: InvitePayloadV3, inviteLink: string,
    root: SigningKeyPair, deviceKeyPair: SigningKeyPair, deviceName: string, selectedParticipantId: string | undefined, keyAgreementPublicKey: string,
): Promise<void> {
    const groupId = invite.groupId;
    const devicePublicKey = deviceKeyPair.publicKey;
    const inspect = async () => inspectInviteClaim(await service.getOperations(groupId), invite, root.publicKey);
    const preview = await inspect();
    const currentDevice = (await service.getGroupState(groupId))?.devices[devicePublicKey];
    if (currentDevice && ((currentDevice.ownerRootPublicKey === root.publicKey && currentDevice.status === 'revoked')
        || currentDevice.ownerRootPublicKey !== root.publicKey)) {
        throw new InviteJoinError('deviceRevoked');
    }
    if (preview.status === 'ready') {
        const participantId = invite.participantId ?? selectedParticipantId;
        if (!preview.participants.some((participant) => participant.participantId === participantId)) {
            throw new InviteJoinError('participantUnavailable');
        }
        try {
            await service.claimInvite(root, inviteLink, participantId);
        } catch (error) {
            // Synchronization can advance the group between preview and commit.
            const updated = await inspect();
            if (updated.status === 'ready') {
                if (!updated.participants.some((participant) => participant.participantId === participantId)) {
                    throw new InviteJoinError('participantUnavailable');
                }
                throw error;
            }
        }
    }
    const state = await service.getGroupState(groupId);
    if (!state || !Object.values(state.participants).some(({ status, claimedRootPublicKey }) => status === 'claimed' && claimedRootPublicKey === root.publicKey)) {
        throw new InviteJoinError('participantUnavailable');
    }
    const device = state.devices[devicePublicKey];
    if (device && ((device.ownerRootPublicKey === root.publicKey && device.status === 'revoked')
        || device.ownerRootPublicKey !== root.publicKey)) {
        throw new InviteJoinError('deviceRevoked');
    }
    if (!device) {
        try {
            await service.authorizeDevice(groupId, root, deviceKeyPair, deviceName, keyAgreementPublicKey);
        } catch (error) {
            const updated = (await service.getGroupState(groupId))?.devices[devicePublicKey];
            if (updated?.status !== 'active' || updated.ownerRootPublicKey !== root.publicKey) throw error;
        }
    }
}
