import { z } from 'zod';
import { canonicalize, hash, sign, signingPublicKeySchema, signingSignatureSchema, verify } from '../crypto.js';
import type { SigningKeyPair, PublicKey, Signature } from '../types.js';
import { groupAccessV3Schema, groupAccessMatches } from './storage.js';

const key = z.string().regex(/^[0-9a-f]{64}$/);
const bodySchema = z.object({
    format: z.literal('fair-money-identity-directory'),
    version: z.literal(3),
    ownerRootPublicKey: signingPublicKeySchema,
    directoryId: z.string().uuid(),
    payload: z.discriminatedUnion('type', [
        z.object({ type: z.literal('GroupShared'), access: groupAccessV3Schema, groupName: z.string().min(1).max(100) }).strict(),
        z.object({ type: z.literal('DeviceRegistered'), devicePublicKey: signingPublicKeySchema, deviceName: z.string().min(1).max(100) }).strict(),
        z.object({ type: z.literal('DeviceRevoked'), devicePublicKey: signingPublicKeySchema }).strict(),
    ]),
}).strict();
const recordSchema = bodySchema.extend({ recordId: key, signature: signingSignatureSchema }).strict();
export type IdentityDirectoryRecord = z.infer<typeof recordSchema>;
export type IdentityDirectoryPayload = IdentityDirectoryRecord['payload'];

export function signIdentityDirectoryRecord(root: SigningKeyPair, directoryId: string, payload: IdentityDirectoryPayload): IdentityDirectoryRecord {
    const version = 3;
    const body = bodySchema.parse({ format: 'fair-money-identity-directory', version, ownerRootPublicKey: root.publicKey, directoryId, payload });
    const message = canonicalize(body);
    return { ...body, recordId: hash(message), signature: sign(message, root.secretKey) };
}

export function parseIdentityDirectoryRecord(value: unknown, owner: string, directoryId: string): IdentityDirectoryRecord {
    const record = recordSchema.parse(value);
    const { recordId, signature, ...body } = record;
    const message = canonicalize(body);
    if (body.ownerRootPublicKey !== owner || body.directoryId !== directoryId
        || hash(message) !== recordId || !verify(message, signature as Signature, owner as PublicKey)) {
        throw new Error('Invalid identity directory signature or namespace');
    }
    return record;
}

/** Add-only records; revocation always wins regardless of arrival order. */
export function projectIdentityDirectory(records: readonly IdentityDirectoryRecord[]) {
    const groups = new Map<string, { access: z.infer<typeof groupAccessV3Schema>; groupName: string }>();
    const devices = new Map<string, string>();
    const revokedDevices = new Set<string>();
    for (const { payload } of [...records].sort((a, b) => (a.recordId < b.recordId ? -1 : a.recordId > b.recordId ? 1 : 0))) {
        if (payload.type === 'GroupShared') {
            const existing = groups.get(payload.access.groupId);
            if (existing && !groupAccessMatches(existing.access, payload.access)) {
                if (!existing.access.keyEpoch && !payload.access.keyEpoch) throw new Error('Conflicting identity directory group access');
                if ((existing.access.keyEpoch ?? 0) > (payload.access.keyEpoch ?? 0)) continue;
            }
            groups.set(payload.access.groupId, { access: payload.access, groupName: payload.groupName });
        } else if (payload.type === 'DeviceRegistered') devices.set(payload.devicePublicKey, payload.deviceName);
        else revokedDevices.add(payload.devicePublicKey);
    }
    return { groups, devices, revokedDevices };
}
