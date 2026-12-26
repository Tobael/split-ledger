import { signedOperationV3Schema, type SignedOperationV3 } from './schemas.js';
import { z } from 'zod';

const base64Secret = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

const accessFields = z.object({
    groupId: z.string().uuid().regex(/^[0-9a-f-]+$/),
    relayUrl: z.string().url().refine((value) => {
        const url = new URL(value);
        if (url.username || url.password || url.hash) return false;
        return ['https:', 'wss:'].includes(url.protocol)
            || (['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) && url.protocol === 'ws:');
    }, { message: 'Relay URL must use HTTPS or WSS' }),
    relayGroupCapability: base64Secret,
    groupSecret: base64Secret,
    relayCipherVersion: z.union([z.literal(1), z.literal(2)]),
    keyEpoch: z.number().int().positive().safe().optional(),
    relayNamespaceId: z.string().uuid().regex(/^[0-9a-f-]+$/).optional(),
    rotationOperationId: z.string().regex(/^[0-9a-f]{64}$/).optional(),
}).strict();

function checkAccess(access: z.infer<typeof accessFields>, context: z.RefinementCtx): void {
    const rotated = access.relayCipherVersion === 2;
    if (rotated !== Boolean(access.keyEpoch && access.relayNamespaceId && access.rotationOperationId)
        || (!rotated && (access.keyEpoch || access.relayNamespaceId || access.rotationOperationId))) {
        context.addIssue({ code: 'custom', message: 'Invalid relay key epoch' });
    }
    for (const field of ['relayGroupCapability', 'groupSecret'] as const) {
        if (!/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(access[field])) {
            context.addIssue({ code: 'custom', path: [field], message: 'Non-canonical access secret' });
        }
    }
}

export const groupAccessV3Schema = accessFields.extend({
    previousEpochs: z.array(accessFields.superRefine(checkAccess)).optional(),
}).strict().superRefine((access, context) => {
    checkAccess(access, context);
    const namespaces = new Set([access.relayNamespaceId ?? access.groupId]);
    for (const prior of access.previousEpochs ?? []) {
        const namespace = prior.relayNamespaceId ?? prior.groupId;
        if (prior.groupId !== access.groupId || prior.relayUrl !== access.relayUrl || namespaces.has(namespace)) {
            context.addIssue({ code: 'custom', path: ['previousEpochs'], message: 'Conflicting archived group access' });
        }
        namespaces.add(namespace);
    }
});

export type GroupAccessV3 = z.infer<typeof groupAccessV3Schema>;

export function groupAccessMatches(left: GroupAccessV3, right: GroupAccessV3): boolean {
    return left.groupId === right.groupId && left.relayUrl === right.relayUrl
        && left.relayGroupCapability === right.relayGroupCapability
        && left.groupSecret === right.groupSecret && left.relayCipherVersion === right.relayCipherVersion
        && left.keyEpoch === right.keyEpoch && left.relayNamespaceId === right.relayNamespaceId
        && left.rotationOperationId === right.rotationOperationId;
}

export function relayNamespaceId(access: GroupAccessV3): string {
    return access.relayNamespaceId ?? access.groupId;
}

export function archiveGroupAccess(previous: GroupAccessV3, next: GroupAccessV3): GroupAccessV3 {
    const { previousEpochs, ...current } = previous;
    const archives = [...(previousEpochs ?? []), current, ...(next.previousEpochs ?? [])];
    const byNamespace = new Map<string, GroupAccessV3>();
    for (const archive of archives) {
        const id = relayNamespaceId(archive);
        const existing = byNamespace.get(id);
        if (existing && !groupAccessMatches(existing, archive)) throw new Error('Conflicting archived group access');
        byNamespace.set(id, archive);
    }
    byNamespace.delete(relayNamespaceId(next));
    return groupAccessV3Schema.parse({ ...next, previousEpochs: [...byNamespace.values()] });
}

/** Durable protocol-v3 operation-set storage. Projection state is always derived, never authoritative. */
export interface OperationStorageV3 {
    putOperation(operation: SignedOperationV3): Promise<void>;
    putOperations(operations: readonly SignedOperationV3[]): Promise<void>;
    getOperation(operationId: string): Promise<SignedOperationV3 | null>;
    getOperations(groupId: string): Promise<SignedOperationV3[]>;
    getGroupIds(): Promise<string[]>;
    deleteGroup(groupId: string): Promise<void>;
    close(): Promise<void>;
}

/** Platform storage for local group encryption material and relay access. */
export interface GroupAccessStorageV3 {
    storeGroupAccess(access: GroupAccessV3): Promise<void>;
    getGroupAccess(groupId: string): Promise<GroupAccessV3 | null>;
    deleteGroupAccess(groupId: string): Promise<void>;
    close(): Promise<void>;
}

function validated(operation: unknown): SignedOperationV3 {
    return signedOperationV3Schema.parse(operation);
}

/** Test and non-persistent host implementation of the v3 storage contract. */
export class InMemoryOperationStorageV3 implements OperationStorageV3 {
    private readonly operations = new Map<string, SignedOperationV3>();

    async putOperation(operation: SignedOperationV3): Promise<void> {
        await this.putOperations([operation]);
    }

    async putOperations(operations: readonly SignedOperationV3[]): Promise<void> {
        const parsed = operations.map(validated);
        for (const operation of parsed) {
            const existing = this.operations.get(operation.operationId);
            if (existing && existing.groupId !== operation.groupId) throw new Error('Operation ID already belongs to another group');
        }
        for (const operation of parsed) this.operations.set(operation.operationId, operation);
    }

    async getOperation(operationId: string): Promise<SignedOperationV3 | null> {
        const operation = this.operations.get(operationId);
        return operation ? validated(operation) : null;
    }

    async getOperations(groupId: string): Promise<SignedOperationV3[]> {
        return [...this.operations.values()]
            .filter((operation) => operation.groupId === groupId)
            .map(validated);
    }

    async getGroupIds(): Promise<string[]> {
        return [...new Set([...this.operations.values()].map(({ groupId }) => groupId))].sort();
    }

    async deleteGroup(groupId: string): Promise<void> {
        for (const [operationId, operation] of this.operations) {
            if (operation.groupId === groupId) this.operations.delete(operationId);
        }
    }

    async close(): Promise<void> {}
}

export class InMemoryGroupAccessStorageV3 implements GroupAccessStorageV3 {
    private readonly groups = new Map<string, GroupAccessV3>();

    async storeGroupAccess(access: GroupAccessV3): Promise<void> {
        const parsed = groupAccessV3Schema.parse(access);
        const existing = this.groups.get(parsed.groupId);
        if (existing && !groupAccessMatches(existing, parsed)) throw new Error('Group access conflicts with retained access');
        this.groups.set(parsed.groupId, existing && (existing.previousEpochs || parsed.previousEpochs) ? archiveGroupAccess(existing, parsed) : parsed);
    }

    async getGroupAccess(groupId: string): Promise<GroupAccessV3 | null> {
        const access = this.groups.get(groupId);
        return access ? groupAccessV3Schema.parse(access) : null;
    }

    async deleteGroupAccess(groupId: string): Promise<void> {
        this.groups.delete(groupId);
    }

    async close(): Promise<void> {}
}
