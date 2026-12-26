import { exchangeEncryptedSet } from '../sync/encrypted-set.js';
import type { Transport } from '../sync/transport.js';
import type { GroupServiceV3 } from './group-service.js';
import { rotationAncestorsV3, rotationChainV3, rotationDescendantsV3 } from './rotation-policy.js';
import { assertRotatedAccessV3 } from './key-rotation.js';
import { validateAuthorizationV3 } from './authorization.js';
import { signedOperationV3Schema } from './schemas.js';
import type { GroupStateV3 } from './projector.js';
import type { GroupAccessV3 } from './storage.js';

export async function synchronizeGroupV3(service: GroupServiceV3, access: GroupAccessV3, transport?: Transport) {
    let waitingForHistory = false;
    let state: GroupStateV3 | null | undefined;
    await exchangeEncryptedSet({
        access, transport,
        parse(value, id) {
            const record = signedOperationV3Schema.parse(value);
            if (record.groupId !== access.groupId || record.operationId !== id) throw new Error('Relay operation ID mismatch');
            return record;
        },
        known: () => service.getOperations(access.groupId),
        async local() {
            const records = await service.getOperations(access.groupId);
            if (!records.length || (access.relayCipherVersion !== 2
                && !records.some(operation => operation.payload.type === 'GroupKeyRotated'))) return records;
            const ordered = validateAuthorizationV3(records);
            const rotations = rotationChainV3(ordered);
            const epoch = access.keyEpoch ?? 0;
            // Publish only the signed transition's historical frontier under an old key.
            // A superseded concurrent rotation also stops carrying fresh operations.
            const ownRotation = access.rotationOperationId ? ordered.find(entry => entry.operationId === access.rotationOperationId) : undefined;
            const canonical = !epoch || rotations[epoch - 1]?.operationId === access.rotationOperationId;
            const transitions = ordered.filter(candidate => candidate.payload.type === 'GroupKeyRotated'
                && candidate.payload.epoch === epoch + 1 && candidate.payload.previousRotationId === access.rotationOperationId);
            const cutoff = canonical ? rotations[epoch] ?? transitions[0] : ownRotation;
            if (access.relayCipherVersion === 2) {
                if (!ownRotation) return [];
                assertRotatedAccessV3(access, ordered);
            }
            if (!cutoff) return canonical ? records : [];
            const allowed = rotationAncestorsV3(cutoff, ordered);
            allowed.add(cutoff.operationId);
            // Never disclose operations that causally descend from a transition
            // under its predecessor key, even if a stale coordinator is replaced.
            const transitionIds = new Set(transitions.map(candidate => candidate.operationId));
            const unsafe = rotationDescendantsV3(ordered, transitionIds);
            for (const candidate of transitions) {
                allowed.add(candidate.operationId);
                for (const id of rotationAncestorsV3(candidate, ordered)) allowed.add(id);
            }
            return records.filter(record => allowed.has(record.operationId) && !unsafe.has(record.operationId));
        },
        id: (record) => record.operationId,
        async accept(records) {
            if (!records.length) return;
            const result = await service.acceptRemoteOperations(access.groupId, records);
            state = result.state;
            waitingForHistory = result.waitingForHistory;
        },
    });
    if (access.relayCipherVersion === 2) {
        const history = await service.getOperations(access.groupId);
        if (!history.some(operation => operation.operationId === access.rotationOperationId)) waitingForHistory = true;
        else assertRotatedAccessV3(access, history);
    }
    state ??= await service.getGroupState(access.groupId);
    return { state, waitingForHistory: waitingForHistory || !state };
}
