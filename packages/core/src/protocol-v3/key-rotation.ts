import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';
import { hkdf } from '@noble/hashes/hkdf';
import { sha256 } from '@noble/hashes/sha2';
import { v4 as uuidv4 } from 'uuid';
import { canonicalize, generateRandomBytes, hash } from '../crypto.js';
import { decodeBase64Url, encodeBase64Url } from '../encoding.js';
import type { DeviceIdentity } from '../types.js';
import { encryptForRelay, decryptFromRelay } from '../sync/group-cipher.js';
import { appendBatchV3, type AppendCommandV3 } from './commands.js';
import { validateAuthorizationV3 } from './authorization.js';
import { projectSlotsV3 } from './membership-authorization.js';
import { rotationChainV3, rotationCoordinatorV3, rotationRecipientsV3, rotationDescendantsV3, rotationAncestorsV3, sameRotation, type RotationDescriptorV3, type RotationWrapV3 } from './rotation-policy.js';
import { archiveGroupAccess, groupAccessV3Schema, type GroupAccessV3 } from './storage.js';
import type { SignedOperationV3 } from './schemas.js';

function materialCommitment(material: Uint8Array): string {
    return hash(material);
}
function wrappingContext(groupId: string, descriptor: RotationDescriptorV3, recipientId: string): Uint8Array {
    // Select fields explicitly: signed payloads also contain their operation type.
    return canonicalize({
        domain: 'fair-money:v3:group-key-wrap:ml-kem-768:1', groupId, recipientId,
        rotationId: descriptor.rotationId, epoch: descriptor.epoch,
        previousRotationId: descriptor.previousRotationId ?? null,
        relayNamespaceId: descriptor.relayNamespaceId, materialCommitment: descriptor.materialCommitment,
    });
}
function wrappingKey(secret: Uint8Array, context: Uint8Array): Uint8Array {
    return hkdf(sha256, secret, context, new TextEncoder().encode('fair-money:v3:group-key-wrap:1'), 32);
}

function wrapMaterial(groupId: string, descriptor: RotationDescriptorV3, recipientId: string,
    keyAgreementPublicKey: string, material: Uint8Array): RotationWrapV3 {
    const { cipherText, sharedSecret } = ml_kem768.encapsulate(decodeBase64Url(keyAgreementPublicKey.slice('ml-kem-768:'.length)));
    const context = wrappingContext(groupId, descriptor, recipientId);
    const key = wrappingKey(sharedSecret, context);
    try {
        return {
            recipientId, kemCiphertext: encodeBase64Url(cipherText),
            encryptedMaterial: encodeBase64Url(encryptForRelay(material, key, context)),
        };
    } finally { key.fill(0); sharedSecret.fill(0); }
}

function accessFromMaterial(previous: GroupAccessV3, rotation: SignedOperationV3, material: Uint8Array): GroupAccessV3 {
    if (rotation.payload.type !== 'GroupKeyRotated' || material.length !== 64
        || materialCommitment(material) !== rotation.payload.materialCommitment) throw new Error('Invalid rotated access material');
    return archiveGroupAccess(previous, groupAccessV3Schema.parse({
        groupId: previous.groupId, relayUrl: previous.relayUrl, relayCipherVersion: 2,
        keyEpoch: rotation.payload.epoch, relayNamespaceId: rotation.payload.relayNamespaceId,
        rotationOperationId: rotation.operationId,
        groupSecret: encodeBase64Url(material.subarray(0, 32)),
        relayGroupCapability: encodeBase64Url(material.subarray(32)),
    }));
}

export function prepareGroupKeyRotationV3(history: readonly SignedOperationV3[], previous: GroupAccessV3, device: DeviceIdentity) {
    const complete = validateAuthorizationV3(history);
    const creator = complete[0]!.actorPublicKey;
    if (rotationCoordinatorV3(complete, creator) !== device.deviceKeyPair.publicKey) return null;
    const chain = rotationChainV3(complete);
    const last = chain.at(-1);
    // When a revoked coordinator had already created an unacknowledged epoch,
    // a successor must not make its fresh operations parents of a rotation
    // distributed through the compromised predecessor namespace.
    const orphanIds = new Set(complete.filter(entry => entry.payload.type === 'GroupKeyRotated'
        && entry.payload.epoch > (previous.keyEpoch ?? 0)
        && !chain.some(canonical => canonical.operationId === entry.operationId)).map(entry => entry.operationId));
    const descendants = rotationDescendantsV3(complete, orphanIds);
    const ordered = complete.filter(entry => !orphanIds.has(entry.operationId) && !descendants.has(entry.operationId));
    const activeRoots = (records: readonly SignedOperationV3[]) => new Set([...projectSlotsV3(records).values()]
        .filter(slot => !slot.disabled && slot.rootPublicKey).map(slot => slot.rootPublicKey!));
    const roots = activeRoots(ordered);
    const fullRoots = activeRoots(complete);
    if (roots.size !== fullRoots.size || [...roots].some(root => !fullRoots.has(root))) return null;
    const recipients = rotationRecipientsV3(ordered, roots);
    const fullRecipients = rotationRecipientsV3(complete, fullRoots);
    if (!recipients.ready || recipients.devices.size !== fullRecipients.devices.size
        || [...recipients.devices].some(([id, value]) => fullRecipients.devices.get(id)?.keyAgreementPublicKey !== value.keyAgreementPublicKey)) return null;
    const material = generateRandomBytes(64);
    try {
        const descriptor: RotationDescriptorV3 = {
            rotationId: uuidv4(), epoch: chain.length + 1, relayNamespaceId: uuidv4(),
            materialCommitment: materialCommitment(material), ...(last ? { previousRotationId: last.operationId } : {}),
        };
        const wraps = [...recipients.devices].map(([id, recipient]) => wrapMaterial(previous.groupId, descriptor, id, recipient.keyAgreementPublicKey, material));
        const payloads: AppendCommandV3['payload'][] = [];
        for (let offset = 0; offset < wraps.length; offset += 16) {
            payloads.push({ type: 'GroupKeyDistribution', ...descriptor, wraps: wraps.slice(offset, offset + 16) });
        }
        payloads.push({ type: 'GroupKeyRotated', ...descriptor });
        const operations = appendBatchV3({ history: ordered, actor: device.deviceKeyPair }, payloads);
        return { operations, access: accessFromMaterial(previous, operations.at(-1)!, material) };
    } finally { material.fill(0); }
}

/** Unwrap only after signed history has established the selected rotation. */
export function receiveGroupKeyRotationV3(history: readonly SignedOperationV3[], previous: GroupAccessV3, device: DeviceIdentity): GroupAccessV3 | null {
    const ordered = validateAuthorizationV3(history);
    const rotation = rotationChainV3(ordered).at(-1);
    if (!rotation || rotation.payload.type !== 'GroupKeyRotated' || rotation.operationId === previous.rotationOperationId) return null;
    const descriptor = rotation.payload;
    const known = rotationAncestorsV3(rotation, ordered);
    const recipientId = hash(new TextEncoder().encode(device.deviceKeyPair.publicKey));
    const wrap = ordered.flatMap(entry => entry.payload.type === 'GroupKeyDistribution' && known.has(entry.operationId)
        && entry.actorPublicKey === rotation.actorPublicKey && sameRotation(entry.payload, descriptor) ? entry.payload.wraps : [])
        .find(candidate => candidate.recipientId === recipientId);
    if (!wrap) return null;
    const seed = decodeBase64Url(device.keyAgreementSeed.slice('ml-kem-768:'.length));
    const keyPair = ml_kem768.keygen(seed);
    seed.fill(0);
    try {
        const sharedSecret = ml_kem768.decapsulate(decodeBase64Url(wrap.kemCiphertext), keyPair.secretKey);
        const context = wrappingContext(previous.groupId, descriptor, recipientId);
        const key = wrappingKey(sharedSecret, context);
        try {
            const material = decryptFromRelay(decodeBase64Url(wrap.encryptedMaterial), key, context);
            try { return accessFromMaterial(previous, rotation, material); } finally { material.fill(0); }
        } finally { sharedSecret.fill(0); key.fill(0); }
    } finally { keyPair.secretKey.fill(0); }
}

export function assertRotatedAccessV3(access: GroupAccessV3, history: readonly SignedOperationV3[], requireCurrent = false): void {
    if (requireCurrent && rotationChainV3(validateAuthorizationV3(history)).at(-1)?.operationId !== access.rotationOperationId) {
        throw new Error('Access does not match the selected group key epoch');
    }
    if (access.relayCipherVersion !== 2) return;
    const rotation = history.find(entry => entry.operationId === access.rotationOperationId);
    if (!rotation || rotation.payload.type !== 'GroupKeyRotated' || rotation.payload.epoch !== access.keyEpoch
        || rotation.payload.relayNamespaceId !== access.relayNamespaceId) throw new Error('Missing signed key rotation');
    const material = new Uint8Array(64);
    material.set(decodeBase64Url(access.groupSecret));
    material.set(decodeBase64Url(access.relayGroupCapability), 32);
    try {
        if (materialCommitment(material) !== rotation.payload.materialCommitment) throw new Error('Rotated access does not match signed commitment');
    } finally { material.fill(0); }
}
