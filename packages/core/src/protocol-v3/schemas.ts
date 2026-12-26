import { z } from 'zod';
import { keyAgreementPublicKeySchema } from '../identity.js';
import { signingPublicKeySchema, signingSignatureSchema } from '../crypto.js';

export const MAX_AMOUNT_MINOR_UNITS_V3 = 1_000_000_000;

const safeInteger = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const positiveSafeInteger = safeInteger.min(1);
const lowercaseUuid = z.string().uuid().regex(/^[0-9a-f-]+$/);
const hash = z.string().regex(/^[0-9a-f]{64}$/);
const publicKey = signingPublicKeySchema;
const name = z.string().min(1).max(100);

export const expenseDataV3Schema = z.object({
    description: z.string().min(1).max(500),
    amountMinorUnits: positiveSafeInteger,
    currency: z.string().regex(/^[A-Z]{3}$/),
    paidBy: lowercaseUuid,
    splits: z.record(lowercaseUuid, safeInteger),
    expenseDate: z.iso.date().optional(),
    importedPayment: z.literal(true).optional(),
    category: z.string().max(100).optional(),
}).strict();

export const claimCapabilityScopeV3Schema = z.enum(['targeted', 'any-unclaimed-slot-reusable']);
export type ClaimCapabilityScopeV3 = z.infer<typeof claimCapabilityScopeV3Schema>;
const reusableProofPublicKey = signingPublicKeySchema;
const reusableProofSignature = signingSignatureSchema;

const keyRotationDescriptor = {
    rotationId: lowercaseUuid,
    epoch: positiveSafeInteger,
    relayNamespaceId: lowercaseUuid,
    materialCommitment: hash,
    previousRotationId: hash.optional(),
};
const keyRotationWrap = z.object({
    recipientId: hash,
    kemCiphertext: z.string().regex(/^[A-Za-z0-9_-]{1450}[AEIMQUYcgkosw048]$/),
    encryptedMaterial: z.string().regex(/^[A-Za-z0-9_-]{122}[AEIMQUYcgkosw048]$/),
}).strict();

export const operationPayloadV3Schema = z.discriminatedUnion('type', [
    z.object({ type: z.literal('GroupCreated'), groupName: name, creatorParticipantId: lowercaseUuid, creatorDisplayName: name, rotationCoordinatorDevicePublicKey: publicKey.optional(), securityVersion: z.literal(1), expenseEditPolicy: z.enum(['collaborative', 'creator-only', 'expense-author']).optional() }).strict(),
    z.object({ type: z.literal('HistoryMerged') }).strict(),
    z.object({ type: z.literal('GroupKeyDistribution'), ...keyRotationDescriptor, wraps: z.array(keyRotationWrap).min(1).max(16) }).strict(),
    z.object({ type: z.literal('GroupKeyRotated'), ...keyRotationDescriptor }).strict(),
    z.object({ type: z.literal('ParticipantSlotCreated'), participantId: lowercaseUuid, displayName: name }).strict(),
    z.object({ type: z.literal('ParticipantSlotRenamed'), participantId: lowercaseUuid, displayName: name }).strict(),
    z.object({ type: z.literal('ParticipantSlotDisabled'), participantId: lowercaseUuid, reason: z.string().max(500).optional() }).strict(),
    z.object({ type: z.literal('ParticipantSlotRestored'), participantId: lowercaseUuid }).strict(),
    z.object({ type: z.literal('ParticipantSlotReset'), participantId: lowercaseUuid, reason: z.string().max(500).optional() }).strict(),
    z.object({ type: z.literal('ClaimCapabilityIssued'), capabilityId: lowercaseUuid, scope: claimCapabilityScopeV3Schema, participantId: lowercaseUuid.optional(), secretCommitment: hash, proofPublicKey: reusableProofPublicKey, displayExpiresAt: positiveSafeInteger.optional() }).strict(),
    z.object({ type: z.literal('ClaimCapabilityRevoked'), capabilityId: lowercaseUuid }).strict(),
    z.object({ type: z.literal('ParticipantSlotClaimed'), capabilityId: lowercaseUuid, participantId: lowercaseUuid, claimantRootPublicKey: publicKey, issueOperationId: hash, claimProof: reusableProofSignature }).strict(),
    z.object({ type: z.literal('ExpenseCreated'), expenseId: lowercaseUuid, expense: expenseDataV3Schema }).strict(),
    z.object({ type: z.literal('ExpenseCorrected'), expenseId: hash, expense: expenseDataV3Schema, reason: z.string().min(1).max(500) }).strict(),
    z.object({ type: z.literal('ExpenseVoided'), expenseId: hash, reason: z.string().max(500).optional() }).strict(),
    z.object({ type: z.literal('SettlementVoided'), paymentOperationId: hash }).strict(),
    z.object({ type: z.literal('SettlementDisputed'), paymentOperationId: hash }).strict(),
    z.object({ type: z.literal('SettlementCreated'), settlementId: lowercaseUuid, from: lowercaseUuid, to: lowercaseUuid, amountMinorUnits: positiveSafeInteger, currency: z.string().regex(/^[A-Z]{3}$/) }).strict(),
    z.object({ type: z.literal('DeviceAuthorized'), ownerRootPublicKey: publicKey, devicePublicKey: publicKey, deviceName: name, deviceProof: signingSignatureSchema, keyAgreementPublicKey: keyAgreementPublicKeySchema }).strict(),
    z.object({ type: z.literal('DeviceRevoked'), ownerRootPublicKey: publicKey, devicePublicKey: publicKey, reason: z.string().max(500).optional() }).strict(),
]);

const operationBodySchema = z.object({
    protocolVersion: z.literal(3),
    signatureSuite: z.literal('ml-dsa-65'),
    groupId: lowercaseUuid,
    parents: z.array(hash).max(32),
    lamportClock: safeInteger,
    createdAt: positiveSafeInteger,
    actorPublicKey: publicKey,
    payload: operationPayloadV3Schema,
}).strict();

export const unsignedOperationV3Schema = operationBodySchema.superRefine((operation, context) => {
    const sortedParents = [...operation.parents].sort();
    if (new Set(operation.parents).size !== operation.parents.length) {
        context.addIssue({ code: z.ZodIssueCode.custom, path: ['parents'], message: 'Parent IDs must be unique' });
    }
    if (operation.parents.some((parent, index) => parent !== sortedParents[index])) {
        context.addIssue({ code: z.ZodIssueCode.custom, path: ['parents'], message: 'Parent IDs must be lexicographically sorted' });
    }
    if (operation.payload.type === 'HistoryMerged' && operation.parents.length < 2) {
        context.addIssue({ code: z.ZodIssueCode.custom, path: ['parents'], message: 'A history merge requires at least two parents' });
    }
    const isRoot = operation.payload.type === 'GroupCreated';
    if (isRoot !== (operation.parents.length === 0 && operation.lamportClock === 0)) {
        context.addIssue({ code: z.ZodIssueCode.custom, message: 'Only GroupCreated may have an empty frontier and clock zero' });
    }
});

export const signedOperationV3Schema = operationBodySchema.extend({
    operationId: hash,
    signature: signingSignatureSchema,
}).strict();

export type OperationPayloadV3 = z.infer<typeof operationPayloadV3Schema>;
export type ExpenseDataV3 = z.infer<typeof expenseDataV3Schema>;
export type UnsignedOperationV3 = z.infer<typeof unsignedOperationV3Schema>;
export type SignedOperationV3 = z.infer<typeof signedOperationV3Schema>;
