import { canonicalize, verify } from '../crypto.js';
import { validateOperationGraphV3 } from './graph.js';
import { rotationCoordinatorV3, rotationRecipientsV3, sameRotation, rotationChainV3, issueInvalidatedByRotationV3, rotationAncestorsV3 } from './rotation-policy.js';
import { verifyReusableClaimProofV3 } from './reusable-claim.js';
import type { PublicKey, Signature } from '../types.js';
import type { SignedOperationV3 } from './schemas.js';

export interface SlotStateV3 {
    participantId: string;
    disabled: boolean;
    rootPublicKey?: string;
}

function causalOperations(
    operation: SignedOperationV3,
    byId: ReadonlyMap<string, SignedOperationV3>,
    ancestorsById: ReadonlyMap<string, ReadonlySet<string>>,
): SignedOperationV3[] {
    const ids = new Set<string>();
    for (const parentId of operation.parents) {
        ids.add(parentId);
        for (const ancestorId of ancestorsById.get(parentId) ?? []) ids.add(ancestorId);
    }
    return [...ids].map((id) => byId.get(id)!).sort((a, b) =>
        a.lamportClock - b.lamportClock || (a.operationId < b.operationId ? -1 : a.operationId > b.operationId ? 1 : 0));
}

/** Return true when the issue belongs to an earlier participant-slot epoch. */
export function claimPredatesResetV3(issue: SignedOperationV3, reset: SignedOperationV3, history: readonly SignedOperationV3[]): boolean {
    const byId = new Map(history.map(operation => [operation.operationId, operation]));
    const visited = new Set<string>();
    const pending = [...issue.parents];
    while (pending.length) {
        const id = pending.pop()!;
        if (id === reset.operationId) return false;
        if (visited.has(id)) continue;
        visited.add(id);
        pending.push(...(byId.get(id)?.parents ?? []));
    }
    return true;
}

export function claimIssueV3(operations: readonly SignedOperationV3[], capabilityId: string): SignedOperationV3 | undefined {
    return operations.find(operation => operation.payload.type === 'ClaimCapabilityIssued' && operation.payload.capabilityId === capabilityId);
}

export function claimInvalidatedByRotationV3(operation: SignedOperationV3, operations: readonly SignedOperationV3[]): boolean {
    if (operation.payload.type !== 'ParticipantSlotClaimed') return false;
    const issue = claimIssueV3(operations, operation.payload.capabilityId);
    const rotation = rotationChainV3(operations).at(-1);
    return Boolean(issue && rotation && issueInvalidatedByRotationV3(issue, operations)
        && !rotationAncestorsV3(rotation, operations).has(operation.operationId));
}

export function projectSlotsV3(operations: readonly SignedOperationV3[]): Map<string, SlotStateV3> {
    const slots = new Map<string, SlotStateV3>();
    const issues = new Map<string, SignedOperationV3>();
    const revoked = new Set<string>();
    const consumed = new Set<string>();
    const resets = new Map<string, SignedOperationV3>();
    for (const operation of operations) {
        const payload = operation.payload;
        if (claimInvalidatedByRotationV3(operation, operations)) continue;
        if (payload.type === 'GroupCreated') {
            slots.set(payload.creatorParticipantId, {
                participantId: payload.creatorParticipantId, disabled: false, rootPublicKey: operation.actorPublicKey,
            });
        } else if (payload.type === 'ParticipantSlotCreated') {
            if (!slots.has(payload.participantId)) {
                slots.set(payload.participantId, { participantId: payload.participantId, disabled: false });
            }
        } else if (payload.type === 'ParticipantSlotDisabled') {
            const slot = slots.get(payload.participantId);
            if (slot) slot.disabled = true;
        } else if (payload.type === 'ParticipantSlotReset' || payload.type === 'ParticipantSlotRestored') {
            const slot = slots.get(payload.participantId);
            if (slot) {
                delete slot.rootPublicKey;
                slot.disabled = false;
            }
            resets.set(payload.participantId, operation);
        } else if (payload.type === 'ClaimCapabilityIssued' && !issues.has(payload.capabilityId)) {
            issues.set(payload.capabilityId, operation);
        } else if (payload.type === 'ClaimCapabilityRevoked') {
            revoked.add(payload.capabilityId);
        } else if (payload.type === 'ParticipantSlotClaimed') {
            const slot = slots.get(payload.participantId);
            if (!slot || slot.rootPublicKey) continue;
            const issue = issues.get(payload.capabilityId);
            const epoch = resets.get(payload.participantId);
            if (epoch && issue && claimPredatesResetV3(issue, epoch, operations)) continue;
            if (!issue || issue.payload.type !== 'ClaimCapabilityIssued' || slot.disabled || revoked.has(payload.capabilityId)
                || consumed.has(payload.capabilityId) || payload.issueOperationId !== issue.operationId
                || [...slots.values()].some(candidate => !candidate.disabled && candidate.rootPublicKey === payload.claimantRootPublicKey)) continue;
            if (issue.payload.scope !== 'any-unclaimed-slot-reusable') consumed.add(payload.capabilityId);
            slot.rootPublicKey = payload.claimantRootPublicKey;
        }
    }
    return slots;
}

export function claimCapabilityEndedV3(history: readonly SignedOperationV3[], capabilityId: string, reusable: boolean): boolean {
    const issue = claimIssueV3(history, capabilityId);
    if (issue && issueInvalidatedByRotationV3(issue, history)) return true;
    return history.some(operation => {
        const payload = operation.payload;
        if (payload.type === 'ClaimCapabilityRevoked') return payload.capabilityId === capabilityId;
        if (reusable) return false;
        return payload.type === 'ParticipantSlotClaimed' && payload.capabilityId === capabilityId
            && !claimInvalidatedByRotationV3(operation, history);
    });
}

function creatorKeyIsActive(actor: string, creatorRoot: string, causal: readonly SignedOperationV3[]): boolean {
    if (actor === creatorRoot) return true;
    const authorized = causal.some(({ payload }) =>
        payload.type === 'DeviceAuthorized'
        && payload.ownerRootPublicKey === creatorRoot
        && payload.devicePublicKey === actor);
    const revoked = causal.some(({ payload }) =>
        payload.type === 'DeviceRevoked'
        && payload.ownerRootPublicKey === creatorRoot
        && payload.devicePublicKey === actor);
    return authorized && !revoked;
}

export function assertMembershipAuthorized(
    operation: SignedOperationV3,
    causal: readonly SignedOperationV3[],
    creatorRoot: string,
    creatorParticipantId: string,
): void {
    const payload = operation.payload;
    // Financial operations are authorized by the financial policy. They do
    // not modify membership, and need no second membership projection.
    if (payload.type === 'ExpenseCreated' || payload.type === 'ExpenseCorrected' || payload.type === 'ExpenseVoided'
        || payload.type === 'SettlementCreated' || payload.type === 'SettlementVoided' || payload.type === 'SettlementDisputed'
        || payload.type === 'HistoryMerged' || payload.type === 'GroupCreated') return;
    const slots = projectSlotsV3(causal);
    const creatorAuthorized = creatorKeyIsActive(operation.actorPublicKey, creatorRoot, causal);
    const requireCreator = () => {
        if (!creatorAuthorized) throw new Error(`Creator authorization required for ${payload.type}`);
    };

    if (payload.type === 'GroupKeyDistribution' || payload.type === 'GroupKeyRotated') {
        if (operation.actorPublicKey !== rotationCoordinatorV3(causal, creatorRoot)) {
            throw new Error('Group key rotation requires the current creator coordinator device');
        }
        const chain = rotationChainV3(causal);
        if (payload.epoch !== chain.length + 1 || payload.previousRotationId !== chain.at(-1)?.operationId
            || payload.relayNamespaceId === operation.groupId
            || causal.some(entry => entry.payload.type === 'GroupKeyRotated' && entry.payload.relayNamespaceId === payload.relayNamespaceId)) {
            throw new Error('Invalid group key rotation epoch');
        }
        if (payload.type === 'GroupKeyRotated') {
            const activeRoots = new Set([...slots.values()].filter(slot => !slot.disabled && slot.rootPublicKey).map(slot => slot.rootPublicKey!));
            const recipients = rotationRecipientsV3(causal, activeRoots);
            const wraps = causal.flatMap(entry => entry.payload.type === 'GroupKeyDistribution'
                && entry.actorPublicKey === operation.actorPublicKey && sameRotation(entry.payload, payload) ? entry.payload.wraps : []);
            const ids = new Set(wraps.map(wrap => wrap.recipientId));
            if (!recipients.ready || ids.size !== wraps.length || ids.size !== recipients.devices.size
                || [...ids].some(id => !recipients.devices.has(id))) {
                throw new Error('Key rotation requires all remaining members and exactly one wrap per eligible device');
            }
        }
        return;
    }
    if (payload.type === 'ParticipantSlotCreated') {
        requireCreator();
        if (slots.has(payload.participantId)) throw new Error('Participant slot already exists');
    } else if (payload.type === 'ParticipantSlotRenamed') {
        requireCreator();
        const slot = slots.get(payload.participantId);
        if (!slot || slot.disabled) throw new Error('Active participant slot required');
    } else if (payload.type === 'ParticipantSlotDisabled') {
        requireCreator();
        if (payload.participantId === creatorParticipantId) throw new Error('Creator slot cannot be disabled');
        if (!slots.has(payload.participantId)) throw new Error('Participant slot does not exist');
    } else if (payload.type === 'ParticipantSlotRestored') {
        requireCreator();
        if (payload.participantId === creatorParticipantId || !slots.get(payload.participantId)?.disabled) {
            throw new Error('Only a disabled participant can be restored');
        }
    } else if (payload.type === 'ParticipantSlotReset') {
        requireCreator();
        const slot = slots.get(payload.participantId);
        if (!slot?.rootPublicKey || payload.participantId === creatorParticipantId) {
            throw new Error('A claimed non-creator slot is required for reset');
        }
    } else if (payload.type === 'ClaimCapabilityIssued') {
        requireCreator();
        const slot = payload.participantId ? slots.get(payload.participantId) : undefined;
        const validTarget = payload.scope === 'targeted'
            && Boolean(slot && !slot.disabled && !slot.rootPublicKey);
        const validGeneric = payload.scope !== 'targeted'
            && payload.participantId === undefined
            && [...slots.values()].some((candidate) => !candidate.disabled && !candidate.rootPublicKey);
        if (!validTarget && !validGeneric) {
            throw new Error('An active unclaimed participant slot is required');
        }
        if (causal.some(({ payload: previous }) => previous.type === 'ClaimCapabilityIssued'
            && previous.capabilityId === payload.capabilityId)) {
            throw new Error('Claim capability ID already exists');
        }
    } else if (payload.type === 'ClaimCapabilityRevoked') {
        requireCreator();
        const issued = causal.find((entry) => entry.payload.type === 'ClaimCapabilityIssued'
            && entry.payload.capabilityId === payload.capabilityId);
        if (!issued || issued.payload.type !== 'ClaimCapabilityIssued'
            || claimCapabilityEndedV3(causal, payload.capabilityId, issued.payload.scope === 'any-unclaimed-slot-reusable')) {
            throw new Error('Active claim capability required');
        }
    } else if (payload.type === 'ParticipantSlotClaimed') {
        if (operation.actorPublicKey !== payload.claimantRootPublicKey) {
            throw new Error('Slot claim must be signed by the claimant root');
        }
        const issue = causal.find((entry) => entry.payload.type === 'ClaimCapabilityIssued'
            && entry.payload.capabilityId === payload.capabilityId);
        if (!issue || issue.payload.type !== 'ClaimCapabilityIssued') {
            throw new Error('Causal claim capability required');
        }
        if (issue.payload.scope === 'targeted' && issue.payload.participantId !== payload.participantId) {
            throw new Error('Targeted claim capability does not allow this participant slot');
        }
        const slot = slots.get(payload.participantId);
        if (!slot || slot.disabled || slot.rootPublicKey) {
            throw new Error('An active unclaimed participant slot is required for claim');
        }
        const latestReset = causal.filter((entry) => (entry.payload.type === 'ParticipantSlotReset' || entry.payload.type === 'ParticipantSlotRestored')
            && entry.payload.participantId === payload.participantId).at(-1);
        if (latestReset && claimPredatesResetV3(issue, latestReset, causal)) {
            throw new Error('Claim capability predates the latest participant slot reset');
        }
        const reusable = issue.payload.scope === 'any-unclaimed-slot-reusable';
        if (claimCapabilityEndedV3(causal, payload.capabilityId, reusable)) throw new Error('Claim capability is no longer active');
        if (causal.some(entry => entry.payload.type === 'ParticipantSlotClaimed'
            && entry.payload.issueOperationId === issue.operationId && entry.payload.participantId === payload.participantId
            && entry.payload.claimantRootPublicKey === payload.claimantRootPublicKey)) throw new Error('Claim already exists');
        if ([...slots.values()].some(candidate => !candidate.disabled && candidate.rootPublicKey === payload.claimantRootPublicKey)) {
            throw new Error('Identity already controls an active participant slot');
        }
        if (payload.issueOperationId !== issue.operationId || !verifyReusableClaimProofV3({
            groupId: operation.groupId, issueOperationId: issue.operationId,
            capabilityId: payload.capabilityId, participantId: payload.participantId,
            claimantRootPublicKey: payload.claimantRootPublicKey,
        }, payload.claimProof, issue.payload.proofPublicKey)) throw new Error('Invalid reusable claim proof');
    } else if (payload.type === 'DeviceAuthorized') {
        if (operation.actorPublicKey !== payload.ownerRootPublicKey) {
            throw new Error('Device authorization must be signed by its owner root');
        }
        const ownsSlot = [...slots.values()].some((slot) =>
            !slot.disabled && slot.rootPublicKey === payload.ownerRootPublicKey);
        if (!ownsSlot) throw new Error('Device owner must control an active participant slot');
        const binding = {
            groupId: operation.groupId, ownerRootPublicKey: payload.ownerRootPublicKey,
            devicePublicKey: payload.devicePublicKey, deviceName: payload.deviceName,
            keyAgreementPublicKey: payload.keyAgreementPublicKey,
        };
        if (!verify(canonicalize({ domain: 'fair-money:v3:device-authorization:1', ...binding }),
            payload.deviceProof as Signature, payload.devicePublicKey as PublicKey)) {
            throw new Error('Device proof of possession required');
        }
        const keyWasUsed = causal.some((entry) =>
            (entry.payload.type === 'DeviceAuthorized' || entry.payload.type === 'DeviceRevoked')
            && entry.payload.devicePublicKey === payload.devicePublicKey);
        if (keyWasUsed) throw new Error('A previously used device key cannot be re-authorized');
    } else if (payload.type === 'DeviceRevoked') {
        const actorIsOwner = operation.actorPublicKey === payload.ownerRootPublicKey;
        const actorIsOwnerDevice = creatorKeyIsActive(
            operation.actorPublicKey,
            payload.ownerRootPublicKey,
            causal,
        );
        if (!actorIsOwner && !actorIsOwnerDevice) throw new Error('Device revocation requires owner authority');
        const targetExists = causal.some((entry) => entry.payload.type === 'DeviceAuthorized'
            && entry.payload.ownerRootPublicKey === payload.ownerRootPublicKey
            && entry.payload.devicePublicKey === payload.devicePublicKey);
        if (!targetExists) throw new Error('Revoked device is not authorized');
    }
}

/** Validate membership and invitation authorization in each operation's causal parent state. */
export function validateMembershipAuthorizationV3(values: readonly unknown[]): SignedOperationV3[] {
    const ordered = validateOperationGraphV3(values);
    const root = ordered[0]!;
    if (root.payload.type !== 'GroupCreated') throw new Error('Invalid protocol v3 root');

    const byId = new Map(ordered.map((operation) => [operation.operationId, operation]));
    const ancestorsById = new Map<string, ReadonlySet<string>>();
    for (const operation of ordered) {
        const ancestors = new Set<string>();
        for (const parentId of operation.parents) {
            ancestors.add(parentId);
            for (const id of ancestorsById.get(parentId) ?? []) ancestors.add(id);
        }
        ancestorsById.set(operation.operationId, ancestors);
    }
    for (const operation of ordered) {
        if (operation === root) continue;
        assertMembershipAuthorized(
            operation,
            causalOperations(operation, byId, ancestorsById),
            root.actorPublicKey,
            root.payload.creatorParticipantId,
        );
    }
    return ordered;
}
