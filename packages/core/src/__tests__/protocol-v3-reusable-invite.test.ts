import { describe, expect, it } from 'vitest';
import { generateKeyPair } from '../crypto.js';
import {
    appendCommandV3, GroupServiceV3,
    InMemoryOperationStorageV3, parseInviteV3,
} from '../protocol-v3/index.js';

async function openGroup() {
    const service = new GroupServiceV3(new InMemoryOperationStorageV3());
    const creator = generateKeyPair();
    const bob = generateKeyPair();
    const charlie = generateKeyPair();
    const dana = generateKeyPair();
    const { groupId } = await service.createGroup({ creator, creatorDisplayName: 'Alice', groupName: 'Trip' });
    const bobId = crypto.randomUUID();
    const charlieId = crypto.randomUUID();
    await service.createParticipantSlot(groupId, creator, 'Bob', bobId);
    await service.createParticipantSlot(groupId, creator, 'Charlie', charlieId);
    const issue = () => service.issueInviteForGroup(groupId, {
        actor: creator, scope: 'any-unclaimed-slot-reusable',
        joinBaseUrl: 'https://join.example', relayUrl: 'wss://relay.example/ws/v3',
        relayCipherVersion: 1 as const, relayGroupCapability: 'A'.repeat(43), groupSecret: 'B'.repeat(42) + 'A',
    });
    const issued = await issue();
    const link = issued.invite.url;
    const invite = parseInviteV3(link);
    const history = () => service.getOperations(groupId);
    return { service, creator, bob, charlie, dana, bobId, charlieId, groupId, issued, link, invite, issue, history };
}

async function fork(history: Awaited<ReturnType<GroupServiceV3['getOperations']>>, groupId: string) {
    const service = new GroupServiceV3(new InMemoryOperationStorageV3());
    await service.acceptOperations(groupId, history);
    return service;
}

describe('reusable open group invitations', () => {
    it('claims different spots using the same link, with no reusable seed in history', async () => {
        const { service, bob, charlie, dana, bobId, charlieId, groupId, creator, link, invite, history } = await openGroup();
        const first = await service.claimInvite(bob, link, bobId);
        expect(first.payload).toMatchObject({ type: 'ParticipantSlotClaimed', participantId: bobId, issueOperationId: invite.issueOperationId });
        if (first.payload.type !== 'ParticipantSlotClaimed') throw new Error('Expected claim');
        expect(first.payload.claimProof?.startsWith('ml-dsa-65:')).toBe(true);
        expect(first.payload).not.toHaveProperty('claimSecret');
        expect(JSON.stringify(await history()).includes(invite.claimSecret)).toBe(false);
        await expect(service.claimInvite(bob, link, charlieId)).rejects.toThrow('already controls');
        await service.claimInvite(charlie, link, charlieId);
        expect((await service.getGroupState(groupId))?.capabilities[invite.capabilityId]?.status).toBe('active');
        await expect(service.claimInvite(dana, link, charlieId)).rejects.toThrow('unclaimed');
        const danaId = crypto.randomUUID();
        await service.createParticipantSlot(groupId, creator, 'Dana', danaId);
        await service.claimInvite(dana, link, danaId);
        const state = await service.getGroupState(groupId);
        expect(state?.participants[danaId]?.claimedRootPublicKey).toBe(dana.publicKey);
        expect(state?.participants[bobId]?.claimedRootPublicKey).toBe(bob.publicKey);
        expect(state?.participants[charlieId]?.claimedRootPublicKey).toBe(charlie.publicKey);
    });

    it('can revoke a shared link after all places have been claimed', async () => {
        const { service, creator, bob, charlie, dana, bobId, charlieId, groupId, link, invite } = await openGroup();
        await service.claimInvite(bob, link, bobId);
        await service.claimInvite(charlie, link, charlieId);
        await service.revokeInvite(groupId, creator, invite.capabilityId);
        expect((await service.getGroupState(groupId))?.capabilities[invite.capabilityId]?.status).toBe('revoked');
        const danaId = crypto.randomUUID();
        await service.createParticipantSlot(groupId, creator, 'Dana', danaId);
        await expect(service.claimInvite(dana, link, danaId)).rejects.toThrow('no longer active');
    });

    it('does not disclose or reuse the proof for a different root, slot, or issue', async () => {
        const { service, bob, charlie, bobId, charlieId, link, invite, history } = await openGroup();
        const before = await history();
        const claim = await service.claimInvite(bob, link, bobId);
        if (claim.payload.type !== 'ParticipantSlotClaimed') throw new Error('Expected claim');
        expect(() => appendCommandV3({ history: before, actor: bob,
            payload: { ...claim.payload, participantId: charlieId } })).toThrow('Invalid reusable claim proof');
        expect(() => appendCommandV3({ history: before, actor: charlie,
            payload: { ...claim.payload, claimantRootPublicKey: charlie.publicKey } })).toThrow('Invalid reusable claim proof');
        expect(() => appendCommandV3({ history: before, actor: bob,
            payload: { ...claim.payload, issueOperationId: 'f'.repeat(64) } })).toThrow('Invalid reusable claim proof');

    });

    it('converges when independent clients claim different slots', async () => {
        const { service, bob, charlie, bobId, charlieId, groupId, link, invite, history } = await openGroup();
        const before = await history();
        const left = await fork(before, groupId);
        const right = await fork(before, groupId);
        const first = await left.claimInvite(bob, link, bobId);
        const second = await right.claimInvite(charlie, link, charlieId);
        await service.acceptOperations(groupId, [first, second]);
        const accepted = await history();
        const [leftState, rightState] = await Promise.all([left.acceptOperations(groupId, accepted), right.acceptOperations(groupId, accepted)]);
        expect(leftState).toEqual(rightState);
        expect(leftState.participants[bobId]?.claimedRootPublicKey).toBe(bob.publicKey);
        expect(leftState.participants[charlieId]?.claimedRootPublicKey).toBe(charlie.publicKey);
        expect(leftState.capabilities[invite.capabilityId]?.status).toBe('active');
    });

    it.each(['same slot', 'same identity'])('converges on one winner for concurrent claims to the %s', async conflict => {
        const { service, bob, charlie, bobId, charlieId, groupId, link, history } = await openGroup();
        const before = await history();
        const left = await fork(before, groupId);
        const right = await fork(before, groupId);
        const first = await left.claimInvite(bob, link, bobId);
        const second = conflict === 'same slot'
            ? await right.claimInvite(charlie, link, bobId)
            : await right.claimInvite(bob, link, charlieId);
        const merged = await service.acceptOperations(groupId, [second, first]);
        expect(await left.acceptOperations(groupId, [second])).toEqual(merged);
        expect(await right.acceptOperations(groupId, [first])).toEqual(merged);
        expect([bobId, charlieId].filter(id => merged.participants[id].status === 'claimed')).toHaveLength(1);
        if (conflict === 'same slot') {
            const loser = merged.participants[bobId].claimedRootPublicKey === bob.publicKey ? charlie : bob;
            await service.claimInvite(loser, link, charlieId);
            expect((await service.getGroupState(groupId))?.participants[charlieId].claimedRootPublicKey).toBe(loser.publicKey);
        }
    });

    it('preserves reset epochs while allowing the old link to claim other available slots', async () => {
        const { service, creator, bob, charlie, dana, bobId, charlieId, link, groupId, issue } = await openGroup();
        await service.claimInvite(bob, link, bobId);
        await service.resetParticipantSlot(groupId, creator, bobId);
        await expect(service.claimInvite(charlie, link, bobId)).rejects.toThrow('predates');
        await service.claimInvite(charlie, link, charlieId);
        const fresh = await issue();
        await service.claimInvite(dana, fresh.invite.url, bobId);
        expect((await service.getGroupState(groupId))?.participants[bobId]?.claimedRootPublicKey).toBe(dana.publicKey);
    });
});
