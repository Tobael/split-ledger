import { z } from 'zod';
import { rootIdentitySchema } from '../identity.js';
import type { SigningKeyPair } from '../types.js';
import { assertRotatedAccessV3 } from './key-rotation.js';
import { deriveGroupStateV3 } from './projector.js';
import { signedOperationV3Schema } from './schemas.js';
import { groupAccessMatches, groupAccessV3Schema } from './storage.js';
import { parseIdentityDirectoryRecord, projectIdentityDirectory } from './identity-directory.js';

export const storedRootIdentitySchema = rootIdentitySchema.extend({ directoryAccess: groupAccessV3Schema }).strict();

// The snapshot format is independent of the password envelope and group protocol.
const IDENTITY_TRANSFER_FORMAT = 'fair-money-identity-transfer';
const IDENTITY_SNAPSHOT_VERSION = 4;

const transferSchema = z.object({
    format: z.literal(IDENTITY_TRANSFER_FORMAT),
    version: z.literal(IDENTITY_SNAPSHOT_VERSION),
    identity: storedRootIdentitySchema.omit({ createdAt: true }),
    directoryRecords: z.array(z.unknown()),
    groups: z.array(z.object({
        access: groupAccessV3Schema,
        operations: z.array(signedOperationV3Schema).min(1),
    }).strict()),
}).strict();

export type IdentityTransfer = z.infer<typeof transferSchema>;

export function createIdentityTransfer(snapshot: Omit<IdentityTransfer, 'format' | 'version'>): IdentityTransfer {
    return parseIdentityTransfer({ ...snapshot, format: IDENTITY_TRANSFER_FORMAT, version: IDENTITY_SNAPSHOT_VERSION });
}

/** Validate the entire snapshot before replacing any local data. */
export function parseIdentityTransfer(value: unknown): IdentityTransfer {
    const transfer = transferSchema.parse(value);
    const root = transfer.identity.rootKeyPair as SigningKeyPair;
    transfer.directoryRecords = transfer.directoryRecords.map((record) => parseIdentityDirectoryRecord(
        record, root.publicKey, transfer.identity.directoryAccess.groupId,
    ));
    const directory = projectIdentityDirectory(transfer.directoryRecords as ReturnType<typeof parseIdentityDirectoryRecord>[]);
    const ids = new Set<string>();
    for (const { access, operations } of transfer.groups) {
        if (access.groupId === transfer.identity.directoryAccess.groupId) throw new Error('Directory cannot be a product group');
        if (ids.has(access.groupId)) throw new Error('Duplicate transferred group');
        ids.add(access.groupId);
        if (operations.some(({ groupId }) => groupId !== access.groupId)) {
            throw new Error('Transferred history belongs to another group');
        }
        const shared = directory.groups.get(access.groupId)?.access;
        if (shared && !groupAccessMatches(shared, access) && !access.keyEpoch && !shared.keyEpoch) {
            throw new Error('Transferred group access conflicts with identity directory');
        }
        const state = deriveGroupStateV3(operations);
        assertRotatedAccessV3(access, operations, true);
        for (const archive of access.previousEpochs ?? []) assertRotatedAccessV3(archive, operations);
        if (!Object.values(state.participants).some(({ claimedRootPublicKey, status }) =>
            status === 'claimed' && claimedRootPublicKey === root.publicKey)) {
            throw new Error('Transferred identity does not own a participant in this group');
        }
    }
    return transfer;
}
