import { v4 as uuidv4 } from 'uuid';

import { hash, sign, canonicalize } from '../crypto.js';
import type { SigningKeyPair } from '../types.js';
import { validateAuthorizationV3, resolveExpenseCreationV3, type ExpenseEditPolicyV3 } from './authorization.js';
import { createInviteV3, type EncryptedInviteV3, type InvitePayloadV3 } from './invite.js';
import { decodeBase64Url } from '../encoding.js';
import { generateReusableClaimKeyV3, signReusableClaimProofV3 } from './reusable-claim.js';
import { signOperationV3 } from './operation.js';
import type { ClaimCapabilityScopeV3, ExpenseDataV3, OperationPayloadV3, SignedOperationV3 } from './schemas.js';

export interface CommandContextV3 {
    history: readonly unknown[];
    actor: SigningKeyPair;
    createdAt?: number;
}

export interface CreateGroupCommandV3 {
    groupName: string;
    creatorDisplayName: string;
    creator: SigningKeyPair;
    groupId?: string;
    creatorParticipantId?: string;
    rotationCoordinatorDevicePublicKey?: string;
    expenseEditPolicy?: ExpenseEditPolicyV3;
    createdAt?: number;
}

export interface AppendCommandV3 {
    history: readonly unknown[];
    actor: SigningKeyPair;
    payload: Exclude<OperationPayloadV3, { type: 'GroupCreated' }>;
    createdAt?: number;
}

function append(
    context: CommandContextV3,
    payload: Exclude<OperationPayloadV3, { type: 'GroupCreated' }>,
): SignedOperationV3 {
    return appendCommandV3({ ...context, payload });
}

export interface IssueClaimCapabilityCommandV3 {
    history: readonly unknown[];
    actor: SigningKeyPair;
    scope?: ClaimCapabilityScopeV3;
    participantId?: string;
    capabilityId?: string;
    displayExpiresAt?: number;
    createdAt?: number;
}

export interface IssuedClaimCapabilityV3 {
    operation: SignedOperationV3;
    claimSecret: string;
}

export interface IssueEncryptedInviteCommandV3 extends IssueClaimCapabilityCommandV3 {
    joinBaseUrl: string;
    relayUrl: string;
    relayGroupCapability: string;
    groupSecret: string;
    relayCipherVersion: 1 | 2;
    relayNamespaceId?: string;
    keyEpoch?: number;
    rotationOperationId?: string;
}

export interface IssuedEncryptedInviteV3 extends IssuedClaimCapabilityV3 {
    invite: EncryptedInviteV3;
}


function currentFrontier(operations: readonly SignedOperationV3[]): SignedOperationV3[] {
    const referenced = new Set(operations.flatMap(({ parents }) => parents));
    return operations.filter(({ operationId }) => !referenced.has(operationId));
}

export function createGroupCommandV3(command: CreateGroupCommandV3): SignedOperationV3 {
    const operation = signOperationV3({
        protocolVersion: 3,
        signatureSuite: 'ml-dsa-65',
        groupId: command.groupId ?? uuidv4(),
        parents: [],
        lamportClock: 0,
        createdAt: command.createdAt ?? Date.now(),
        actorPublicKey: command.creator.publicKey,
        payload: {
            type: 'GroupCreated',
            groupName: command.groupName,
            creatorParticipantId: command.creatorParticipantId ?? uuidv4(),
            creatorDisplayName: command.creatorDisplayName,
            rotationCoordinatorDevicePublicKey: command.rotationCoordinatorDevicePublicKey,
            securityVersion: 1,
            expenseEditPolicy: command.expenseEditPolicy,
        },
    }, command.creator.secretKey);
    validateAuthorizationV3([operation]);
    return operation;
}

/** Bound the number of parents while retaining every causal branch. */
export function mergeFrontierV3(command: CommandContextV3): SignedOperationV3[] {
    const history = validateAuthorizationV3(command.history);
    const frontier = currentFrontier(history).sort((a, b) => a.lamportClock - b.lamportClock
        || (a.operationId < b.operationId ? -1 : a.operationId > b.operationId ? 1 : 0));
    const merges: SignedOperationV3[] = [];
    while (frontier.length > 32) {
        const parents = frontier.splice(0, 32);
        const merge = signOperationV3({
            protocolVersion: 3,
            signatureSuite: 'ml-dsa-65',
            groupId: history[0]!.groupId,
            parents: parents.map(parent => parent.operationId).sort(),
            lamportClock: Math.max(...parents.map(parent => parent.lamportClock)) + 1,
            createdAt: command.createdAt ?? Date.now(),
            actorPublicKey: command.actor.publicKey,
            payload: { type: 'HistoryMerged' },
        }, command.actor.secretKey);
        merges.push(merge);
        frontier.push(merge);
    }
    return merges;
}

/** Build, sign, and authorize one operation against the current full frontier. */
export function appendCommandV3(command: AppendCommandV3): SignedOperationV3 {
    const additions = appendBatchV3(command, [command.payload]);
    if (additions.length !== 1) throw new Error('Merge the history frontier before appending a single operation');
    return additions[0]!;
}

/** Build one chain for a reviewed import, validating the complete union before storage. */
export function appendBatchV3(
    command: CommandContextV3, payloads: readonly AppendCommandV3['payload'][],
): SignedOperationV3[] {
    const merges = mergeFrontierV3(command);
    const accepted = validateAuthorizationV3([...command.history, ...merges]);
    let frontier = currentFrontier(accepted);
    const additions = payloads.map(payload => {
        const operation = signOperationV3({
            protocolVersion: 3,
            signatureSuite: 'ml-dsa-65',
            groupId: accepted[0]!.groupId,
            parents: frontier.map(({ operationId }) => operationId).sort(),
            lamportClock: Math.max(...frontier.map(({ lamportClock }) => lamportClock)) + 1,
            createdAt: command.createdAt ?? Date.now(),
            actorPublicKey: command.actor.publicKey,
            payload,
        }, command.actor.secretKey);
        frontier = [operation];
        return operation;
    });
    validateAuthorizationV3([...accepted, ...additions]);
    return [...merges, ...additions];
}

/** Issue a capability while keeping its bearer secret outside signed group history. */
export function issueClaimCapabilityCommandV3(
    command: IssueClaimCapabilityCommandV3,
): IssuedClaimCapabilityV3 {
    const scope = command.scope ?? 'targeted';
    if ((scope === 'targeted') !== Boolean(command.participantId)) {
        throw new Error('Targeted claim capabilities require exactly one participant ID');
    }
    const { claimSecret, proofPublicKey } = generateReusableClaimKeyV3();
    const operation = appendCommandV3({
        history: command.history,
        actor: command.actor,
        createdAt: command.createdAt,
        payload: {
            type: 'ClaimCapabilityIssued',
            capabilityId: command.capabilityId ?? uuidv4(),
            scope,
            participantId: command.participantId,
            secretCommitment: hash(decodeBase64Url(claimSecret)),
            proofPublicKey,
            displayExpiresAt: command.displayExpiresAt,
        },
    });
    return { operation, claimSecret };
}

export function issueEncryptedInviteCommandV3(
    command: IssueEncryptedInviteCommandV3,
): IssuedEncryptedInviteV3 {
    const issued = issueClaimCapabilityCommandV3(command);
    if (issued.operation.payload.type !== 'ClaimCapabilityIssued') {
        throw new Error('Unexpected claim capability operation');
    }
    const invite = createInviteV3({
        protocolVersion: 3,
        groupId: issued.operation.groupId,
        relayUrl: command.relayUrl,
        relayGroupCapability: command.relayGroupCapability,
        groupSecret: command.groupSecret,
        relayCipherVersion: command.relayCipherVersion,
        ...(command.relayCipherVersion === 2 ? { relayNamespaceId: command.relayNamespaceId, keyEpoch: command.keyEpoch,
            rotationOperationId: command.rotationOperationId } : {}),
        scope: issued.operation.payload.scope,
        participantId: command.participantId,
        capabilityId: issued.operation.payload.capabilityId,
        claimSecret: issued.claimSecret,
        issueOperationId: issued.operation.operationId,
        displayExpiresAt: command.displayExpiresAt,
    }, command.joinBaseUrl);
    return { ...issued, invite };
}

export function authorizeDeviceCommandV3(
    context: CommandContextV3,
    device: SigningKeyPair,
    deviceName: string,
    keyAgreementPublicKey: string,
): SignedOperationV3 {
    const groupId = validateAuthorizationV3(context.history)[0]!.groupId;
    const binding = {
        groupId, ownerRootPublicKey: context.actor.publicKey, devicePublicKey: device.publicKey, deviceName,
        keyAgreementPublicKey,
    };
    return append(context, {
        type: 'DeviceAuthorized', ownerRootPublicKey: binding.ownerRootPublicKey,
        devicePublicKey: device.publicKey, deviceName,
        keyAgreementPublicKey,
        deviceProof: sign(canonicalize({ domain: 'fair-money:v3:device-authorization:1', ...binding }), device.secretKey),
    });
}

export function revokeDeviceCommandV3(
    context: CommandContextV3,
    ownerRootPublicKey: string,
    devicePublicKey: string,
    reason?: string,
): SignedOperationV3 {
    return append(context, { type: 'DeviceRevoked', ownerRootPublicKey, devicePublicKey, reason });
}

export function createParticipantSlotCommandV3(
    context: CommandContextV3,
    displayName: string,
    participantId: string = uuidv4(),
): SignedOperationV3 {
    return append(context, { type: 'ParticipantSlotCreated', participantId, displayName });
}

export function renameParticipantSlotCommandV3(
    context: CommandContextV3,
    participantId: string,
    displayName: string,
): SignedOperationV3 {
    return append(context, { type: 'ParticipantSlotRenamed', participantId, displayName });
}

export function disableParticipantSlotCommandV3(
    context: CommandContextV3,
    participantId: string,
    reason?: string,
): SignedOperationV3 {
    return append(context, { type: 'ParticipantSlotDisabled', participantId, reason });
}

export function resetParticipantSlotCommandV3(
    context: CommandContextV3,
    participantId: string,
    reason?: string,
): SignedOperationV3 {
    return append(context, { type: 'ParticipantSlotReset', participantId, reason });
}

export function revokeClaimCapabilityCommandV3(
    context: CommandContextV3,
    capabilityId: string,
): SignedOperationV3 {
    return append(context, { type: 'ClaimCapabilityRevoked', capabilityId });
}

export function claimReusableParticipantSlotCommandV3(
    context: CommandContextV3,
    invite: InvitePayloadV3,
    participantId: string,
): SignedOperationV3 {
    const binding = {
        groupId: invite.groupId, issueOperationId: invite.issueOperationId,
        capabilityId: invite.capabilityId, participantId, claimantRootPublicKey: context.actor.publicKey,
    };
    return append(context, {
        type: 'ParticipantSlotClaimed', capabilityId: invite.capabilityId, participantId,
        claimantRootPublicKey: context.actor.publicKey, issueOperationId: invite.issueOperationId,
        claimProof: signReusableClaimProofV3(binding, invite.claimSecret),
    });
}

export function createExpenseCommandV3(
    context: CommandContextV3,
    expense: ExpenseDataV3,
    expenseId: string = uuidv4(),
): SignedOperationV3 {
    return append(context, { type: 'ExpenseCreated', expenseId, expense });
}

export function correctExpenseCommandV3(
    context: CommandContextV3,
    expenseId: string,
    expense: ExpenseDataV3,
    reason: string,
): SignedOperationV3 {
    const created = resolveExpenseCreationV3(expenseId, validateAuthorizationV3(context.history), true);
    if (!created) throw new Error('Expense correction requires an existing expense');
    return append(context, { type: 'ExpenseCorrected', expenseId: created.operationId, expense, reason });
}

export function voidExpenseCommandV3(
    context: CommandContextV3,
    expenseId: string,
    reason?: string,
): SignedOperationV3 {
    const created = resolveExpenseCreationV3(expenseId, validateAuthorizationV3(context.history), true);
    if (!created) throw new Error('Expense void requires an existing expense');
    return append(context, { type: 'ExpenseVoided', expenseId: created.operationId, reason });
}

export function createSettlementCommandV3(
    context: CommandContextV3,
    from: string,
    to: string,
    amountMinorUnits: number,
    currency: string,
    settlementId: string = uuidv4(),
): SignedOperationV3 {
    return append(context, {
        type: 'SettlementCreated', settlementId, from, to, amountMinorUnits, currency,
    });
}
