import { exchangeEncryptedSet } from '../sync/encrypted-set.js';
import type { Transport } from '../sync/transport.js';
import type { DeviceIdentity, SigningKeyPair } from '../types.js';
import { deviceKeyAgreementPublicKey } from '../identity.js';
import { deriveGroupStateV3 } from './projector.js';
import type { SignedOperationV3 } from './schemas.js';
import { assertRotatedAccessV3, prepareGroupKeyRotationV3, receiveGroupKeyRotationV3 } from './key-rotation.js';
import { rotationChainV3 } from './rotation-policy.js';
import { validateAuthorizationV3 } from './authorization.js';
import { GroupServiceV3 } from './group-service.js';
import { synchronizeGroupV3 } from './group-sync.js';
import { parseIdentityDirectoryRecord, projectIdentityDirectory, signIdentityDirectoryRecord, type IdentityDirectoryPayload, type IdentityDirectoryRecord } from './identity-directory.js';
import type { GroupAccessStorageV3, GroupAccessV3, OperationStorageV3 } from './storage.js';
import { groupAccessMatches, archiveGroupAccess } from './storage.js';

export interface IdentitySyncStorage extends OperationStorageV3, GroupAccessStorageV3 {
    getDirectoryRecords(directoryId: string): Promise<IdentityDirectoryRecord[]>;
    putDirectoryRecords(records: IdentityDirectoryRecord[]): Promise<void>;
    isGroupHidden(groupId: string): Promise<boolean>;
    commitKeyRotation(previous: GroupAccessV3, expectedIds: string[], operations: SignedOperationV3[], next: GroupAccessV3): Promise<void>;
    advanceGroupAccess(previous: GroupAccessV3, next: GroupAccessV3): Promise<void>;
}
export interface SyncIdentity {
    rootKeyPair: SigningKeyPair;
    device: DeviceIdentity;
    directoryAccess: GroupAccessV3;
}

/** Identity-private discovery; never a product group or durable relay dependency. */
export class IdentitySyncService {
    private readonly groups: GroupServiceV3;
    constructor(private readonly storage: IdentitySyncStorage, private readonly identity: SyncIdentity) {
        this.groups = new GroupServiceV3(storage);
    }
    async records() {
        return (await this.storage.getDirectoryRecords(this.identity.directoryAccess.groupId)).map((record) =>
            parseIdentityDirectoryRecord(record, this.identity.rootKeyPair.publicKey, this.identity.directoryAccess.groupId));
    }
    async isRevoked() {
        return projectIdentityDirectory(await this.records()).revokedDevices.has(this.identity.device.deviceKeyPair.publicKey);
    }

    private async append(payload: IdentityDirectoryPayload) {
        await this.storage.putDirectoryRecords([signIdentityDirectoryRecord(
            this.identity.rootKeyPair, this.identity.directoryAccess.groupId, payload,
        )]);
    }
    async registerDevice() {
        if (await this.isRevoked()) return;
        await this.append({ type: 'DeviceRegistered', devicePublicKey: this.identity.device.deviceKeyPair.publicKey, deviceName: this.identity.device.deviceName });
    }
    async shareGroup(groupId: string) {
        if (await this.isRevoked() || await this.storage.isGroupHidden(groupId)) return;
        const state = await this.groups.getGroupState(groupId);
        const access = await this.storage.getGroupAccess(groupId);
        if (!state || !access || !Object.values(state.participants).some(({ claimedRootPublicKey, status }) =>
            claimedRootPublicKey === this.identity.rootKeyPair.publicKey && status === 'claimed')) return;
        const { previousEpochs: _archive, ...current } = access;
        await this.append({ type: 'GroupShared', access: current, groupName: state.groupName });
    }
    async revokeDevice(devicePublicKey: string) {
        if (await this.isRevoked()) throw new Error('Current device is revoked');
        const directory = projectIdentityDirectory(await this.records());
        if (!directory.devices.has(devicePublicKey)) throw new Error('Unknown identity device');
        await this.append({ type: 'DeviceRevoked', devicePublicKey });
        await this.applyRevocations();
    }
    private async applyRevocations(onlyGroupId?: string) {
        let changed = false;
        const revoked = projectIdentityDirectory(await this.records()).revokedDevices;
        for (const groupId of onlyGroupId ? [onlyGroupId] : await this.storage.getGroupIds()) {
            const state = await this.groups.getGroupState(groupId);
            if (!state) continue;
            for (const key of revoked) {
                const device = state.devices[key];
                if (device?.ownerRootPublicKey === this.identity.rootKeyPair.publicKey && device.status === 'active') {
                    // Materialize the signed identity-wide decision, including on a revoked session.
                    await this.groups.revokeDevice(groupId, this.identity.rootKeyPair, this.identity.rootKeyPair.publicKey, key, 'Revoked by identity owner');
                    changed = true;
                }
            }
        }
        return changed;
    }
    private async advanceRotation(groupId: string, access: GroupAccessV3): Promise<GroupAccessV3> {
        const history = await this.storage.getOperations(groupId);
        if (!history.length || await this.isRevoked()) return access;
        const state = deriveGroupStateV3(history);
        if (!Object.values(state.participants).some(person => person.status === 'claimed'
            && person.claimedRootPublicKey === this.identity.rootKeyPair.publicKey)) return access;
        const ownDevice = state.devices[this.identity.device.deviceKeyPair.publicKey];
        if (ownDevice?.status === 'revoked' && ownDevice.ownerRootPublicKey === this.identity.rootKeyPair.publicKey) return access;
        const ordered = validateAuthorizationV3(history);
        const latest = rotationChainV3(ordered).at(-1);
        let predecessor = access;
        if (latest?.operationId !== access.rotationOperationId) {
            const received = receiveGroupKeyRotationV3(history, access, this.identity.device);
            if (received) {
                await this.storage.advanceGroupAccess(access, received);
                return received;
            }
            const knownPredecessor = access.previousEpochs?.find(prior => prior.rotationOperationId === latest?.operationId);
            if (!knownPredecessor) return access;
            predecessor = knownPredecessor;
        }
        if (!state.keyRotation?.pending || !state.keyRotation.ready
            || state.keyRotation.coordinatorDevicePublicKey !== this.identity.device.deviceKeyPair.publicKey) return access;
        const rotation = prepareGroupKeyRotationV3(history, predecessor, this.identity.device);
        if (!rotation) return access;
        const next = archiveGroupAccess(access, rotation.access);
        await this.storage.commitKeyRotation(access, history.map(entry => entry.operationId), rotation.operations, next);
        return next;
    }

    private async synchronizeEpochs(access: GroupAccessV3, transportFor?: (access: GroupAccessV3) => Transport) {
        let current = access;
        // An older namespace is needed for members who have not yet received the transition.
        for (const archive of current.previousEpochs ?? []) {
            try { await synchronizeGroupV3(this.groups, archive, transportFor?.(archive)); }
            catch { /* The current epoch remains usable independently of an old cache. */ }
        }
        for (let attempt = 0; attempt < 64; attempt++) {
            const result = await synchronizeGroupV3(this.groups, current, transportFor?.(current));
            const next = await this.advanceRotation(current.groupId, current);
            if (groupAccessMatches(current, next)) {
                const belongs = Object.values(result.state?.participants ?? {}).some(person => person.status === 'claimed'
                    && person.claimedRootPublicKey === this.identity.rootKeyPair.publicKey);
                const keyMissing = belongs && (result.state?.keyRotation?.epoch ?? 0) > (current.keyEpoch ?? 0);
                return { ...result, waitingForHistory: result.waitingForHistory || keyMissing };
            }
            // Publish the commit to its predecessor before publishing new history.
            try { await synchronizeGroupV3(this.groups, current, transportFor?.(current)); }
            catch { /* Retained archives are retried on the next sync. */ }
            current = next;
        }
        throw new Error('Group key rotation synchronization limit exceeded');
    }

    async synchronize(transportFor?: (access: GroupAccessV3) => Transport) {
        const errors = new Map<string, unknown>();
        const waitingForHistory = new Set<string>();
        await this.registerDevice();
        for (const groupId of await this.storage.getGroupIds()) {
            try {
                const retained = await this.storage.getGroupAccess(groupId);
                if (retained) await this.advanceRotation(groupId, retained);
                await this.shareGroup(groupId);
            } catch (error) {
                errors.set(groupId, error);
            }
        }
        const access = this.identity.directoryAccess;
        try {
            await exchangeEncryptedSet({
                access, transport: transportFor?.(access),
                local: () => this.records(), id: (record) => record.recordId,
                parse: (value, id) => {
                    const record = parseIdentityDirectoryRecord(value, this.identity.rootKeyPair.publicKey, access.groupId);
                    if (record.recordId !== id) throw new Error('Directory record ID mismatch');
                    return record;
                },
                accept: async (incoming) => {
                    const union = new Map((await this.records()).map((record) => [record.recordId, record]));
                    for (const record of incoming) union.set(record.recordId, record);
                    projectIdentityDirectory([...union.values()]);
                    await this.storage.putDirectoryRecords(incoming);
                },
            });
        } catch (error) { errors.set(access.groupId, error); }
        const directory = projectIdentityDirectory(await this.records());
        const revoked = directory.revokedDevices.has(this.identity.device.deviceKeyPair.publicKey);
        if (!revoked) {
            for (const { access: groupAccess } of directory.groups.values()) {
                if (groupAccess.groupId === access.groupId) continue;
                if (await this.storage.isGroupHidden(groupAccess.groupId)) continue;
                const local = await this.storage.getGroupAccess(groupAccess.groupId);
                if (!local) await this.storage.storeGroupAccess(groupAccess);
                else if (!groupAccessMatches(local, groupAccess)) {
                    if (groupAccess.relayCipherVersion !== 2 || (groupAccess.keyEpoch ?? 0) < (local.keyEpoch ?? 0)) {
                        if (groupAccess.relayCipherVersion !== 2 && !local.keyEpoch) errors.set(groupAccess.groupId, new Error('Discovered access conflicts with local group access'));
                        continue;
                    }
                    try {
                        await synchronizeGroupV3(this.groups, groupAccess, transportFor?.(groupAccess));
                        const history = validateAuthorizationV3(await this.storage.getOperations(groupAccess.groupId));
                        assertRotatedAccessV3(groupAccess, history);
                        if (rotationChainV3(history).at(-1)?.operationId === groupAccess.rotationOperationId) {
                            await this.storage.advanceGroupAccess(local, archiveGroupAccess(local, groupAccess));
                        }
                    } catch (error) { errors.set(groupAccess.groupId, error); }
                }
            }
        }
        await this.applyRevocations();
        // One unavailable relay must not prevent independent groups from syncing.
        await Promise.all((await this.storage.getGroupIds()).map(async (groupId) => {
            const groupAccess = await this.storage.getGroupAccess(groupId);
            if (!groupAccess) return;
            try {
                const result = await this.synchronizeEpochs(groupAccess, transportFor);
                if (result.waitingForHistory) waitingForHistory.add(groupId);
                let needsPublication = await this.applyRevocations(groupId);
                const state = result.state;
                const ownsParticipant = state && Object.values(state.participants).some(({ claimedRootPublicKey, status }) =>
                    claimedRootPublicKey === this.identity.rootKeyPair.publicKey && status === 'claimed');
                const device = state?.devices[this.identity.device.deviceKeyPair.publicKey];
                const keyAgreement = deviceKeyAgreementPublicKey(this.identity.device);
                if (ownsParticipant && !revoked && !device) {
                    await this.groups.authorizeDevice(groupId, this.identity.rootKeyPair, this.identity.device.deviceKeyPair, this.identity.device.deviceName, keyAgreement);
                    needsPublication = true;
                }
                const retained = await this.storage.getGroupAccess(groupId);
                if (retained) {
                    const next = await this.advanceRotation(groupId, retained);
                    if (needsPublication || !groupAccessMatches(retained, next)) await this.synchronizeEpochs(next, transportFor);
                }
                await this.shareGroup(groupId);
            } catch (error) { errors.set(groupId, error); }
        }));
        // A device authorization can arrive in the same round as an identity-wide revocation.
        await this.applyRevocations();
        return { errors, waitingForHistory, revoked };
    }
}
