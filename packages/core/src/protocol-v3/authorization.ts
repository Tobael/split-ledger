import { assertMembershipAuthorized, projectSlotsV3, type SlotStateV3 } from './membership-authorization.js';
import { validateOperationGraphV3 } from './graph.js';
import { verifyOperationV3 } from './operation.js';
import { projectGroupStateV3 } from './projector.js';
import { MAX_AMOUNT_MINOR_UNITS_V3, type ExpenseDataV3, type SignedOperationV3 } from './schemas.js';

export type ExpenseEditPolicyV3 = 'collaborative' | 'creator-only' | 'expense-author';

export const defaultExpenseEditPolicyV3: ExpenseEditPolicyV3 = 'collaborative';

function compareOperations(a: SignedOperationV3, b: SignedOperationV3): number {
    return a.lamportClock - b.lamportClock || (a.operationId < b.operationId ? -1 : a.operationId > b.operationId ? 1 : 0);
}

export function ancestorsFor(
    operation: SignedOperationV3,
    byId: ReadonlyMap<string, SignedOperationV3>,
): SignedOperationV3[] {
    const found = new Map<string, SignedOperationV3>();
    const pending = [...operation.parents];
    while (pending.length > 0) {
        const id = pending.pop()!;
        if (found.has(id)) continue;
        const parent = byId.get(id)!;
        found.set(id, parent);
        pending.push(...parent.parents);
    }
    return [...found.values()].sort(compareOperations);
}

export function activeDeviceOwner(actor: string, causal: readonly SignedOperationV3[]): string | undefined {
    const authorizations = causal.filter(({ payload }) =>
        payload.type === 'DeviceAuthorized' && payload.devicePublicKey === actor);
    const authorization = authorizations.at(0);
    if (!authorization || authorization.payload.type !== 'DeviceAuthorized') return undefined;
    const ownerRootPublicKey = authorization.payload.ownerRootPublicKey;
    const revoked = causal.some(({ payload }) =>
        payload.type === 'DeviceRevoked'
        && payload.ownerRootPublicKey === ownerRootPublicKey
        && payload.devicePublicKey === actor);
    return revoked ? undefined : ownerRootPublicKey;
}

function activeActorParticipant(
    operation: SignedOperationV3,
    causal: readonly SignedOperationV3[],
    participants: ReadonlyMap<string, SlotStateV3>,
): SlotStateV3 {
    const owner = activeDeviceOwner(operation.actorPublicKey, causal);
    if (!owner) throw new Error('An authorized active participant device is required');
    const participant = [...participants.values()].find((candidate) =>
        !candidate.disabled && candidate.rootPublicKey === owner);
    if (!participant) throw new Error(`${operation.payload.type} requires an authorized active participant device`);
    return participant;
}

function assertExpenseDataParticipants(
    expense: ExpenseDataV3,
    participants: ReadonlyMap<string, SlotStateV3>,
): void {
    const referenced = new Set([expense.paidBy, ...Object.keys(expense.splits)]);
    for (const participantId of referenced) {
        const participant = participants.get(participantId);
        if (!participant || participant.disabled) throw new Error('Expense references an inactive participant slot');
    }
    if (expense.importedPayment && (expense.splits[expense.paidBy] || Object.values(expense.splits).filter(Boolean).length !== 1)) {
        throw new Error('An imported payment requires one distinct recipient');
    }
    const splitTotal = Object.values(expense.splits).reduce((sum, share) => sum + BigInt(share), 0n);
    if (splitTotal !== BigInt(expense.amountMinorUnits)) throw new Error('Expense splits must sum exactly to its amount');
}

export function resolveExpenseCreationV3(expenseId: string, causal: readonly SignedOperationV3[], requireUnique = false): SignedOperationV3 | undefined {
    const matches = causal.filter(entry => entry.payload.type === 'ExpenseCreated'
        && (entry.operationId === expenseId || (requireUnique && entry.payload.expenseId === expenseId)));
    if (requireUnique && matches.length > 1) throw new Error('Expense ID is ambiguous; use its creating operation ID');
    return matches[0];
}

function expenseCreatorParticipant(
    expenseId: string,
    causal: readonly SignedOperationV3[],
    participants: ReadonlyMap<string, SlotStateV3>,
): SlotStateV3 | undefined {
    const created = resolveExpenseCreationV3(expenseId, causal);
    if (!created) return undefined;
    const createdCausal = ancestorsFor(created, new Map(causal.map(operation => [operation.operationId, operation])));
    const owner = activeDeviceOwner(created.actorPublicKey, createdCausal);
    return [...participants.values()].find(({ rootPublicKey }) => rootPublicKey === owner);
}

function assertExpenseAuthorized(
    operation: SignedOperationV3,
    causal: readonly SignedOperationV3[],
    creatorParticipantId: string,
    expenseEditPolicy: ExpenseEditPolicyV3,
): void {
    const payload = operation.payload;
    if (!['ExpenseCreated', 'ExpenseCorrected', 'ExpenseVoided', 'SettlementCreated', 'SettlementVoided', 'SettlementDisputed'].includes(payload.type)) return;
    const participants = projectSlotsV3(causal);
    const actor = activeActorParticipant(operation, causal, participants);

    if (payload.type === 'SettlementDisputed') {
        const original = causal.find(entry => entry.operationId === payload.paymentOperationId);
        if (!original || original.payload.type !== 'SettlementCreated' || original.payload.to !== actor.participantId) {
            throw new Error('Only the recipient can dispute a payment');
        }
        if (causal.some(entry => entry.payload.type === 'SettlementDisputed'
            && entry.payload.paymentOperationId === payload.paymentOperationId)) throw new Error('Payment already disputed');
        return;
    }
    if (payload.type === 'SettlementVoided') {
        const original = causal.find(entry => entry.operationId === payload.paymentOperationId);
        if (!original || original.payload.type !== 'SettlementCreated'
            || original.payload.from !== actor.participantId
            || activeDeviceOwner(original.actorPublicKey, ancestorsFor(original, new Map(causal.map(op => [op.operationId, op])))) !== actor.rootPublicKey) {
            throw new Error('Only the original payer can void a payment');
        }
        if (causal.some(entry => entry.payload.type === 'SettlementVoided'
            && entry.payload.paymentOperationId === payload.paymentOperationId)) throw new Error('Payment already voided');
        return;
    }
    if (payload.type === 'SettlementCreated') {
        if (actor.participantId !== payload.from) throw new Error('Settlement must be signed by the paying participant device');
        const recipient = participants.get(payload.to);
        if (!recipient || recipient.disabled) throw new Error('Settlement recipient must be active');
        if (payload.from === payload.to) throw new Error('Settlement participants must differ');
        const balances = projectGroupStateV3(causal).balances[payload.currency];
        if (payload.amountMinorUnits > MAX_AMOUNT_MINOR_UNITS_V3
            || payload.amountMinorUnits > -(balances?.[payload.from] ?? 0)
            || payload.amountMinorUnits > (balances?.[payload.to] ?? 0)) {
            throw new Error('Payment exceeds the open balance');
        }
        return;
    }

    if (payload.type === 'ExpenseCreated') {
        const createdExpenseId = payload.expenseId;
        if (payload.expense.amountMinorUnits > MAX_AMOUNT_MINOR_UNITS_V3) throw new Error('Expense exceeds amount limit');
        assertExpenseDataParticipants(payload.expense, participants);
        if (causal.some((entry) => entry.payload.type === 'ExpenseCreated'
            && entry.payload.expenseId === createdExpenseId)) {
            throw new Error('Expense ID already exists in causal state');
        }
        return;
    }

    if (payload.type !== 'ExpenseCorrected' && payload.type !== 'ExpenseVoided') return;
    const referencedExpenseId = payload.expenseId;

    const created = resolveExpenseCreationV3(referencedExpenseId, causal);
    if (!created) throw new Error('Expense correction or void requires an existing expense');
    const byId = new Map(causal.map(entry => [entry.operationId, entry]));
    const voided = causal.some(entry => entry.payload.type === 'ExpenseVoided'
        && resolveExpenseCreationV3(entry.payload.expenseId, ancestorsFor(entry, byId))?.operationId === created.operationId);
    if (payload.type === 'ExpenseCorrected' && created.payload.type === 'ExpenseCreated'
        && (created.payload.expense.importedPayment || payload.expense.importedPayment)) {
        throw new Error('Void the imported payment and review it again');
    }
    if (voided) throw new Error('A causally voided expense cannot be changed');

    if (expenseEditPolicy === 'creator-only' && actor.participantId !== creatorParticipantId) {
        throw new Error('Expense edit requires the group creator');
    }
    if (expenseEditPolicy === 'expense-author') {
        const author = expenseCreatorParticipant(referencedExpenseId, causal, participants);
        if (author?.participantId !== actor.participantId) throw new Error('Expense edit requires its author');
    }
    if (payload.type === 'ExpenseCorrected') {
        if (payload.expense.amountMinorUnits > MAX_AMOUNT_MINOR_UNITS_V3) throw new Error('Expense exceeds amount limit');
        assertExpenseDataParticipants(payload.expense, participants);
    }
}

/** Validate the complete currently specified v3 authorization policy. */
export function validateAuthorizationV3(
    values: readonly unknown[],
): SignedOperationV3[] {
    const ordered = validateOperationGraphV3(values);
    const root = ordered[0]!;
    if (root.payload.type !== 'GroupCreated') throw new Error('Invalid protocol v3 root');
    const byId = new Map(ordered.map((operation) => [operation.operationId, operation]));
    for (const operation of ordered) {
        if (operation !== root) assertCausalAuthorization(operation, root, byId);
    }
    return ordered;
}

function assertCausalAuthorization(operation: SignedOperationV3, root: SignedOperationV3, byId: ReadonlyMap<string, SignedOperationV3>): void {
    if (root.payload.type !== 'GroupCreated') throw new Error('Invalid protocol v3 root');
    const causal = ancestorsFor(operation, byId);
    assertMembershipAuthorized(operation, causal, root.actorPublicKey, root.payload.creatorParticipantId);
    assertExpenseAuthorized(operation, causal, root.payload.creatorParticipantId,
        root.payload.expenseEditPolicy ?? defaultExpenseEditPolicyV3);
}

/** Validate a received operation set in one causal pass. Invalid records and
 * their descendants are excluded without revalidating the accepted prefix. */
export function selectValidOperationsV3(groupId: string, local: readonly SignedOperationV3[], incoming: readonly SignedOperationV3[]) {
    const localIds = new Set(local.map(operation => operation.operationId));
    const candidates = new Map(local.map(operation => [operation.operationId, operation]));
    for (const operation of incoming) if (!candidates.has(operation.operationId)) candidates.set(operation.operationId, operation);
    const ordered = [...candidates.values()].sort(compareOperations);
    const localRoot = local.find(operation => operation.payload.type === 'GroupCreated');
    const accepted = new Map<string, SignedOperationV3>();
    let root: SignedOperationV3 | undefined;
    let missingHistory = false;
    for (const candidate of ordered) {
        try {
            const operation = verifyOperationV3(candidate);
            if (operation.groupId !== groupId) throw new Error('Remote operation belongs to another group');
            if (operation.payload.type === 'GroupCreated') {
                if (root || (localRoot && localRoot.operationId !== operation.operationId)) throw new Error('Conflicting group root');
                root = operation;
            } else {
                if (operation.parents.some(parent => !candidates.has(parent))) missingHistory = true;
                if (!root || operation.parents.some(parent => !accepted.has(parent))) throw new Error('Missing or rejected parent');
                if (operation.lamportClock !== Math.max(...operation.parents.map(parent => accepted.get(parent)!.lamportClock)) + 1) {
                    throw new Error('Invalid Lamport clock');
                }
                assertCausalAuthorization(operation, root, accepted);
            }
            accepted.set(operation.operationId, operation);
        } catch (error) {
            // A damaged local history must remain visible as an error.
            if (localIds.has(candidate.operationId)) throw error;
        }
    }
    return { operations: [...accepted.values()], missingHistory };
}
