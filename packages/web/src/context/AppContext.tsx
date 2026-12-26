/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useCallback, useEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import {
    type AppendCommandV3,
    createRootIdentity,
    claimCapabilityEndedV3,
    createDeviceIdentity,
    deviceKeyAgreementPublicKey,
    parseInviteV3,
    groupAccessFromInviteV3,
    type GroupId,
    type SigningKeyPair,
    type DeviceIdentity,
    GroupServiceV3,
    InMemoryOperationStorageV3,
    groupAccessMatches,
    createGroupAccessV3,
    IdentitySyncService,
    projectIdentityDirectory,
    synchronizeGroupV3,
    type GroupStateV3,
    type GroupAccessV3,
    type ExpenseDataV3,
} from '@fair-money/core';
import { IndexedDbOperationStorageV3 } from '../storage/IndexedDbOperationStorageV3';
import { personalBalances } from '../utils/dashboard';
import { BrowserDeviceInfo } from '../platform/BrowserDeviceInfo';
import { BrowserRelaySettings } from '../platform/BrowserRelaySettings';
import { BrowserSyncLifecycle } from '../platform/BrowserSyncLifecycle';
import { exportIdentitySnapshot, importIdentitySnapshot } from '../utils/identity-transfer';
import type { InvitePreview } from '../utils/invite-claim';
import { requestPersistentStorage, type PersistenceStatus } from '../platform/BrowserPersistentStorage';

// ─── Types ───

interface IdentityState {
    displayName: string;
    rootKeyPair: SigningKeyPair;
    device: DeviceIdentity;
    directoryAccess: GroupAccessV3;
}

interface GroupSummary {
    groupId: GroupId;
    name: string;
    memberCount: number;
    balances: Record<string, number>;
    archived: boolean;
    waitingForHistory?: boolean;
}

type SyncStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

export type InviteLink = { url: string; capabilityId: string };
type InviteTarget = { scope: 'targeted'; participantId: string } | { scope: 'any-unclaimed-slot-reusable' };

type ReviewedChange = Extract<AppendCommandV3['payload'], {
    type: 'ParticipantSlotRestored' | 'SettlementVoided' | 'SettlementDisputed' | 'ParticipantSlotCreated' | 'ExpenseCreated';
}>;

interface AppContextValue {
    applyChanges: (state: GroupStateV3, changes: ReviewedChange[]) => Promise<void>;
    // Identity
    identity: IdentityState | null;
    createIdentity: (displayName: string) => Promise<void>;
    updateIdentity: (updated: IdentityState) => Promise<void>;
    isOnboarded: boolean;
    identityReady: boolean;
    currentDeviceRevoked: boolean;

    // Groups
    groups: GroupSummary[];
    setArchived: (groupId: GroupId, archived: boolean) => Promise<void>;
    refreshGroups: () => Promise<void>;

    // Group detail helpers
    getGroupStateV3: (groupId: GroupId) => Promise<GroupStateV3 | null>;
    createParticipantSlotV3: (groupId: GroupId, displayName: string) => Promise<void>;
    issueInviteV3: (groupId: GroupId, target: InviteTarget) => Promise<InviteLink>;
    revokeOpenInvitesV3: (groupId: GroupId) => Promise<void>;
    prepareInviteV3: (inviteLink: string) => Promise<InvitePreview>;
    claimInviteV3: (inviteLink: string, participantId?: string) => Promise<GroupId>;
    createExpenseV3: (groupId: GroupId, expense: ExpenseDataV3) => Promise<void>;
    correctExpenseV3: (groupId: GroupId, expenseId: string, expense: ExpenseDataV3, reason: string) => Promise<void>;
    voidExpenseV3: (groupId: GroupId, expenseId: string, reason?: string) => Promise<void>;
    createSettlementV3: (groupId: GroupId, from: string, to: string, amountMinorUnits: number, currency: string) => Promise<void>;
    renameParticipantV3: (groupId: GroupId, participantId: string, displayName: string) => Promise<void>;
    disableParticipantV3: (groupId: GroupId, participantId: string) => Promise<void>;
    resetParticipantV3: (groupId: GroupId, participantId: string) => Promise<void>;
    getAuthorizedDevicesV3: () => Promise<Map<string, { name: string; groups: GroupId[] }>>;
    revokeDeviceV3: (devicePublicKey: string) => Promise<void>;

    // Sync
    syncStatus: SyncStatus;
    groupsWaitingForHistory: ReadonlySet<GroupId>;

    deleteGroup: (groupId: GroupId) => Promise<void>;
    importIdentityFromJson: (jsonPayload: string) => Promise<void>;
    exportIdentityBackup: () => Promise<string>;
    createGroup: (name: string) => Promise<GroupId>;
    lastUpdate: number;
    persistenceWarning: string | null;
    persistenceStatus: PersistenceStatus;
    protectStorage: () => Promise<void>;
    preferredRelayUrl: string;
    setPreferredRelayUrl: (url: string) => boolean;
    deleteIdentity: () => Promise<void>;
}

export type { IdentityState };

const AppContext = createContext<AppContextValue | null>(null);

// ─── Provider ───

export function AppProvider({ children }: { children: ReactNode }) {
    const relaySettings = useMemo(() => new BrowserRelaySettings(import.meta.env.VITE_RELAY_URL as string | undefined), []);
    const [identity, setIdentity] = useState<IdentityState | null>(null);
    const [identityReady, setIdentityReady] = useState(false);
    const [currentDeviceRevoked, setCurrentDeviceRevoked] = useState(false);
    const [persistenceWarning, setPersistenceWarning] = useState<string | null>(null);
    const [persistenceStatus, setPersistenceStatus] = useState<PersistenceStatus>('checking');
    const protectStorage = useCallback(async () => {
        setPersistenceStatus(await requestPersistentStorage());
    }, []);
    useEffect(() => { void requestPersistentStorage().then(setPersistenceStatus); }, []);
    const refreshSequence = useRef(0);
    const [groups, setGroups] = useState<GroupSummary[]>([]);
    const [lastUpdate, setLastUpdate] = useState(0);
    const [syncStatus, setSyncStatus] = useState<SyncStatus>('disconnected');
    const [groupsWaitingForHistory, setGroupsWaitingForHistory] = useState<Set<GroupId>>(() => new Set());
    const [storageReady, setStorageReady] = useState(false);
    const [preferredRelayUrl, setPreferredRelayUrlState] = useState(() => relaySettings.preferredRelayUrl());

    const operationStorageV3 = useMemo(() => new IndexedDbOperationStorageV3(), []);
    const groupServiceV3 = useMemo(() => new GroupServiceV3(operationStorageV3), [operationStorageV3]);
    const deviceInfo = useMemo(() => new BrowserDeviceInfo(), []);
    const syncLifecycle = useMemo(() => new BrowserSyncLifecycle(), []);

    const activeSyncs = useRef(new Set<Promise<unknown>>());
    const syncAgain = useRef(false);
    const fullSync = useRef<Promise<void> | null>(null);
    const identitySyncService = useMemo(() => identity ? new IdentitySyncService(operationStorageV3, identity) : null, [identity, operationStorageV3]);
    const transferInProgress = useRef(false);

    const performGroupSyncV3 = useCallback(async (access: GroupAccessV3) => {
        setSyncStatus('connecting');
        try {
            const result = await synchronizeGroupV3(groupServiceV3, access);
            setGroupsWaitingForHistory((current) => {
                const next = new Set(current);
                if (result.waitingForHistory) next.add(access.groupId as GroupId);
                else next.delete(access.groupId as GroupId);
                return next;
            });
            setSyncStatus('connected');
            return result;
        } catch (error) {
            setSyncStatus('disconnected');
            throw error;
        }
    }, [groupServiceV3]);

    const syncGroupV3 = useCallback(async (access: GroupAccessV3) => {
        if (transferInProgress.current) throw new Error('Identity import is in progress');
        const pending = performGroupSyncV3(access);
        activeSyncs.current.add(pending);
        try {
            return await pending;
        } finally {
            activeSyncs.current.delete(pending);
        }
    }, [performGroupSyncV3]);

    // Load persisted group entries on mount
    useEffect(() => {
        const initializeStorage = async () => {
            const stored = await operationStorageV3.loadIdentity();
            if (stored) {
                const { root, device } = stored;
                setIdentity({ displayName: root.displayName, rootKeyPair: root.rootKeyPair, directoryAccess: root.directoryAccess, device });
            } else {
                await operationStorageV3.checkWritable();
            }
            setStorageReady(true);
            setIdentityReady(true);
        };

        initializeStorage()
            .catch(() => {
                setPersistenceWarning('Identity or ledger storage could not be opened.');
                setIdentityReady(true);
            });
    }, [operationStorageV3]);

    const persistIdentity = useCallback(async (nextIdentity: IdentityState) => {
        await operationStorageV3.saveIdentity({ root: {
            rootKeyPair: nextIdentity.rootKeyPair,
            displayName: nextIdentity.displayName,
            createdAt: Date.now(),
            directoryAccess: nextIdentity.directoryAccess,
        }, device: nextIdentity.device });
        setIdentity(nextIdentity);
    }, [operationStorageV3]);

    const setPreferredRelayUrl = useCallback((value: string) => {
        const { url, persisted } = relaySettings.savePreferredRelayUrl(value);
        setPreferredRelayUrlState(url);
        return persisted;
    }, [relaySettings]);

    const refreshGroups = useCallback(async (currentIdentity = identity) => {
        if (!currentIdentity) return;
        const sequence = ++refreshSequence.current;
        const summaries: GroupSummary[] = [];
        const archives = await operationStorageV3.archivedGroupIds();
        const service = new IdentitySyncService(operationStorageV3, currentIdentity);
        const directory = projectIdentityDirectory(await service.records());
        let revoked = await service.isRevoked();
        for (const groupId of await groupServiceV3.getGroupIds()) {
            const state = await groupServiceV3.getGroupState(groupId);
            if (!state) {
                const shared = directory.groups.get(groupId);
                if (shared) summaries.push({ groupId: groupId as GroupId, name: shared.groupName, memberCount: 0, balances: {}, archived: archives.has(groupId), waitingForHistory: true });
                continue;
            }
            const participant = Object.values(state.participants).find(
                ({ claimedRootPublicKey, status }) => status === 'claimed' && claimedRootPublicKey === currentIdentity.rootKeyPair.publicKey,
            );
            if (!participant) continue;
            const device = state.devices[currentIdentity.device.deviceKeyPair.publicKey];
            revoked ||= device?.ownerRootPublicKey === currentIdentity.rootKeyPair.publicKey && device.status === 'revoked';
            summaries.push({
                groupId: groupId as GroupId,
                name: state.groupName,
                memberCount: Object.values(state.participants).filter(({ status }) => status !== 'disabled').length,
                balances: personalBalances(state.balances, participant.participantId),
                archived: archives.has(groupId),
            });
        }
        // A sync started before a local payment or archive change may finish last.
        if (sequence !== refreshSequence.current) return;
        setCurrentDeviceRevoked(revoked);
        setGroups(summaries);
        setLastUpdate(previous => previous + 1);
    }, [groupServiceV3, identity, operationStorageV3]);

    const synchronizeIdentityV3 = useCallback(async () => {
        if (!identitySyncService || transferInProgress.current) return;
        if (fullSync.current) {
            syncAgain.current = true;
            return fullSync.current;
        }
        const pending = (async () => {
            do {
                syncAgain.current = false;
                setSyncStatus('connecting');
                try {
                    const result = await identitySyncService.synchronize();
                    if (transferInProgress.current) return;
                    setGroupsWaitingForHistory(new Set([...result.waitingForHistory] as GroupId[]));
                    setSyncStatus(result.errors.size ? 'disconnected' : 'connected');
                    await refreshGroups();
                } catch {
                    setSyncStatus('disconnected');
                }
            } while (syncAgain.current && !transferInProgress.current);
        })();
        fullSync.current = pending;
        activeSyncs.current.add(pending);
        try { await pending; }
        finally {
            activeSyncs.current.delete(pending);
            fullSync.current = null;
        }
    }, [identitySyncService, refreshGroups]);

    const createGroup = useCallback(async (name: string) => {
        if (!identity) throw new Error('Identity not ready');
        if (await identitySyncService?.isRevoked()) throw new Error('Current device is revoked');

        try {
            const state = await groupServiceV3.createGroup({
                groupName: name,
                creatorDisplayName: identity.displayName,
                creator: identity.rootKeyPair,
                rotationCoordinatorDevicePublicKey: identity.device.deviceKeyPair.publicKey,
            });
            const groupId = state.groupId as GroupId;
            await groupServiceV3.authorizeDevice(
                groupId,
                identity.rootKeyPair,
                identity.device.deviceKeyPair,
                identity.device.deviceName,
                deviceKeyAgreementPublicKey(identity.device),
            );
            const access = createGroupAccessV3(groupId, preferredRelayUrl);
            await operationStorageV3.storeGroupAccess(access);
            await identitySyncService?.shareGroup(groupId);
            void synchronizeIdentityV3();

            await refreshGroups();

            return groupId;
        } catch (e) {
            console.error('Failed to create group', e);
            throw e;
        }
    }, [identity, preferredRelayUrl, refreshGroups, groupServiceV3, operationStorageV3, identitySyncService, synchronizeIdentityV3]);



    const setArchived = useCallback(async (groupId: GroupId, archived: boolean) => {
        await operationStorageV3.setArchived(groupId, archived);
        await refreshGroups();
    }, [operationStorageV3, refreshGroups]);

    const deleteGroup = useCallback(async (groupId: GroupId) => {
        transferInProgress.current = true;
        try {
            await Promise.allSettled([...activeSyncs.current]);
            await groupServiceV3.deleteGroup(groupId);
            await refreshGroups();
            setGroupsWaitingForHistory((current) => {
                const next = new Set(current);
                next.delete(groupId);
                return next;
            });
        } finally { transferInProgress.current = false; }
    }, [refreshGroups, groupServiceV3]);

    const createIdentity = useCallback(async (displayName: string) => {
        const root = createRootIdentity(displayName);
        const device = createDeviceIdentity(root.rootKeyPair, deviceInfo.deviceName(displayName));
        const newIdentity = {
            displayName,
            rootKeyPair: root.rootKeyPair,
            device,
            directoryAccess: createGroupAccessV3(crypto.randomUUID(), preferredRelayUrl),
        };
        await new IdentitySyncService(operationStorageV3, newIdentity).registerDevice();
        await persistIdentity(newIdentity);
    }, [deviceInfo, persistIdentity, preferredRelayUrl, operationStorageV3]);

    const importIdentityFromJson = useCallback(async (jsonPayload: string) => {
        void protectStorage();
        transferInProgress.current = true;
        let newIdentity: IdentityState;
        try {
            // Finish old-identity requests before atomically replacing local state.
            await Promise.allSettled([...activeSyncs.current]);
            newIdentity = await importIdentitySnapshot(
                jsonPayload, deviceInfo.deviceName('Fair Money'), operationStorageV3,
            );
            setGroupsWaitingForHistory(new Set());
            await refreshGroups(newIdentity);
        } finally {
            transferInProgress.current = false;
        }
        // Activate the new session only after lifting the import gate, so its initial sync runs.
        setIdentity(newIdentity);
    }, [deviceInfo, operationStorageV3, refreshGroups, protectStorage]);

    const exportIdentityBackup = useCallback(async () => {
        if (!identity) throw new Error('Identity not ready');
        if (await identitySyncService?.isRevoked()) throw new Error('Current device is revoked');
        return exportIdentitySnapshot(identity, operationStorageV3);
    }, [identity, operationStorageV3, identitySyncService]);

    const updateIdentity = useCallback(async (updated: IdentityState) => {
        await persistIdentity(updated);
    }, [persistIdentity]);

    const deleteIdentity = useCallback(async () => {
        transferInProgress.current = true;
        try {
            await Promise.allSettled([...activeSyncs.current]);
            await operationStorageV3.replaceGroups([], [], null);
            refreshSequence.current++;
            setIdentity(null);
            setGroups([]);
            setCurrentDeviceRevoked(false);
            setGroupsWaitingForHistory(new Set());
            setSyncStatus('disconnected');
        } finally { transferInProgress.current = false; }
    }, [operationStorageV3]);

    const getGroupStateV3 = useCallback(async (groupId: GroupId) => {
        return groupServiceV3.getGroupState(groupId);
    }, [groupServiceV3]);

    const createParticipantSlotV3 = useCallback(async (groupId: GroupId, displayName: string) => {
        if (!identity) throw new Error('Identity not ready');
        if (await identitySyncService?.isRevoked()) throw new Error('Current device is revoked');
        const normalizedName = displayName.trim();
        if (!normalizedName) throw new Error('Participant name is required');
        await groupServiceV3.createParticipantSlot(groupId, identity.device.deviceKeyPair, normalizedName);
        await refreshGroups();
        void synchronizeIdentityV3();
    }, [groupServiceV3, identity, refreshGroups, identitySyncService, synchronizeIdentityV3]);

    const issueInviteV3 = useCallback(async (groupId: GroupId, target: InviteTarget) => {
        if (!identity) throw new Error('Identity not ready');
        if (await identitySyncService?.isRevoked()) throw new Error('Current device is revoked');
        const [state, access] = await Promise.all([
            groupServiceV3.getGroupState(groupId),
            operationStorageV3.getGroupAccess(groupId),
        ]);
        if (!state || !access) throw new Error('Local group access is unavailable');
        try {
            if (target.scope === 'targeted') {
                if (state.participants[target.participantId]?.status !== 'unclaimed') {
                    throw new Error('Only unclaimed participant slots can receive invites');
                }
                for (const capability of Object.values(state.capabilities)) {
                    if (capability.participantId === target.participantId && capability.status === 'active') {
                        await groupServiceV3.revokeInvite(groupId, identity.device.deviceKeyPair, capability.capabilityId);
                    }
                }
            } else if (!Object.values(state.participants).some(({ status }) => status === 'unclaimed')) {
                throw new Error('An open invite requires an unclaimed participant slot');
            }

            const { invite, operation } = await groupServiceV3.issueInviteForGroup(groupId, {
                ...target,
                actor: identity.device.deviceKeyPair,
                joinBaseUrl: relaySettings.joinBaseUrl(),
                relayUrl: access.relayUrl,
                relayGroupCapability: access.relayGroupCapability,
                groupSecret: access.groupSecret,
                relayCipherVersion: access.relayCipherVersion,
                relayNamespaceId: access.relayNamespaceId,
                keyEpoch: access.keyEpoch,
                rotationOperationId: access.rotationOperationId,
            });
            if (operation.payload.type !== 'ClaimCapabilityIssued') throw new Error('Unexpected invite operation');
            return { url: invite.url, capabilityId: operation.payload.capabilityId };
        } finally {
            // A replacement may have revoked the previous link before issuance failed.
            setLastUpdate(previous => previous + 1);
            void synchronizeIdentityV3();
        }
    }, [groupServiceV3, identity, operationStorageV3, relaySettings, synchronizeIdentityV3, identitySyncService]);

    const revokeOpenInvitesV3 = useCallback(async (groupId: GroupId) => {
        if (!identity) throw new Error('Identity not ready');
        if (await identitySyncService?.isRevoked()) throw new Error('Current device is revoked');
        const history = await groupServiceV3.getOperations(groupId);
        const seen = new Set<string>();
        try {
            for (const { payload } of history) {
                if (payload.type !== 'ClaimCapabilityIssued' || seen.has(payload.capabilityId)) continue;
                seen.add(payload.capabilityId);
                if (payload.scope !== 'targeted' && !claimCapabilityEndedV3(history, payload.capabilityId, payload.scope === 'any-unclaimed-slot-reusable')) {
                    await groupServiceV3.revokeInvite(groupId, identity.device.deviceKeyPair, payload.capabilityId);
                }
            }
        } finally {
            setLastUpdate(previous => previous + 1);
            void synchronizeIdentityV3();
        }
    }, [groupServiceV3, identity, identitySyncService, synchronizeIdentityV3]);

    const loadInviteHistory = useCallback(async (inviteLink: string) => {
        const invite = parseInviteV3(inviteLink);
        const access = groupAccessFromInviteV3(invite);
        const retained = await operationStorageV3.getGroupAccess(access.groupId);
        if (retained && !groupAccessMatches(retained, access)) {
            const { InviteJoinError } = await import('../utils/invite-claim');
            if ((retained.keyEpoch ?? 0) > (access.keyEpoch ?? 0)) throw new InviteJoinError('inviteRevoked');
            throw new Error('Invitation conflicts with retained group access');
        }
        const previewService = retained ? groupServiceV3 : new GroupServiceV3(new InMemoryOperationStorageV3());
        const result = retained ? await syncGroupV3(access) : await synchronizeGroupV3(previewService, access);
        if (result.waitingForHistory || !result.state) {
            const { InviteJoinError } = await import('../utils/invite-claim');
            throw new InviteJoinError('waitingForMember');
        }
        return { invite, access, history: await previewService.getOperations(invite.groupId) };
    }, [operationStorageV3, syncGroupV3, groupServiceV3]);

    const prepareInviteV3 = useCallback(async (inviteLink: string) => {
        if (!identity) throw new Error('Identity not ready');
        const { invite, history } = await loadInviteHistory(inviteLink);
        const { inspectInviteClaim } = await import('../utils/invite-claim');
        return inspectInviteClaim(history, invite, identity.rootKeyPair.publicKey);
    }, [identity, loadInviteHistory]);

    const claimInviteV3 = useCallback(async (inviteLink: string, participantId?: string): Promise<GroupId> => {
        if (!identity) throw new Error('Identity not ready');
        const { completeInviteClaim, inspectInviteClaim, InviteJoinError } = await import('../utils/invite-claim');
        if (await identitySyncService?.isRevoked()) throw new InviteJoinError('deviceRevoked');
        const { invite, access, history } = await loadInviteHistory(inviteLink);
        inspectInviteClaim(history, invite, identity.rootKeyPair.publicKey);
        await groupServiceV3.acceptOperations(invite.groupId, history);
        await completeInviteClaim(groupServiceV3, invite, inviteLink, identity.rootKeyPair,
            identity.device.deviceKeyPair, identity.device.deviceName, participantId, deviceKeyAgreementPublicKey(identity.device));
        await operationStorageV3.storeGroupAccess(access);
        await identitySyncService?.shareGroup(invite.groupId);
        await refreshGroups();
        void synchronizeIdentityV3();
        return invite.groupId as GroupId;
    }, [groupServiceV3, identity, loadInviteHistory, refreshGroups, identitySyncService, synchronizeIdentityV3, operationStorageV3]);

    const publishGroupV3 = useCallback(async () => {
        await refreshGroups();
        void synchronizeIdentityV3();
    }, [refreshGroups, synchronizeIdentityV3]);

    const applyChanges = useCallback(async (state: GroupStateV3, changes: ReviewedChange[]) => {
        if (!identity || await identitySyncService?.isRevoked()) throw new Error('Device unavailable');
        await operationStorageV3.appendReviewedChanges(state, identity.device.deviceKeyPair, changes);
        await publishGroupV3();
    }, [identity, identitySyncService, operationStorageV3, publishGroupV3]);

    const createExpenseV3 = useCallback(async (groupId: GroupId, expense: ExpenseDataV3) => {
        if (!identity) throw new Error('Identity not ready');
        if (await identitySyncService?.isRevoked()) throw new Error('Current device is revoked');
        await groupServiceV3.createExpense(groupId, identity.device.deviceKeyPair, expense);
        await publishGroupV3();
    }, [groupServiceV3, identity, publishGroupV3, identitySyncService]);

    const correctExpenseV3 = useCallback(async (
        groupId: GroupId,
        expenseId: string,
        expense: ExpenseDataV3,
        reason: string,
    ) => {
        if (!identity) throw new Error('Identity not ready');
        if (await identitySyncService?.isRevoked()) throw new Error('Current device is revoked');
        await groupServiceV3.correctExpense(groupId, identity.device.deviceKeyPair, expenseId, expense, reason);
        await publishGroupV3();
    }, [groupServiceV3, identity, publishGroupV3, identitySyncService]);

    const voidExpenseV3 = useCallback(async (groupId: GroupId, expenseId: string, reason?: string) => {
        if (!identity) throw new Error('Identity not ready');
        if (await identitySyncService?.isRevoked()) throw new Error('Current device is revoked');
        await groupServiceV3.voidExpense(groupId, identity.device.deviceKeyPair, expenseId, reason);
        await publishGroupV3();
    }, [groupServiceV3, identity, publishGroupV3, identitySyncService]);

    const createSettlementV3 = useCallback(async (
        groupId: GroupId,
        from: string,
        to: string,
        amountMinorUnits: number,
        currency: string,
    ) => {
        if (!identity) throw new Error('Identity not ready');
        if (await identitySyncService?.isRevoked()) throw new Error('Current device is revoked');
        await groupServiceV3.createSettlement(
            groupId,
            identity.device.deviceKeyPair,
            from,
            to,
            amountMinorUnits,
            currency,
        );
        await publishGroupV3();
    }, [groupServiceV3, identity, publishGroupV3, identitySyncService]);

    const renameParticipantV3 = useCallback(async (
        groupId: GroupId,
        participantId: string,
        displayName: string,
    ) => {
        if (!identity) throw new Error('Identity not ready');
        if (await identitySyncService?.isRevoked()) throw new Error('Current device is revoked');
        const normalizedName = displayName.trim();
        if (!normalizedName) throw new Error('Participant name is required');
        await groupServiceV3.renameParticipantSlot(groupId, identity.device.deviceKeyPair, participantId, normalizedName);
        await publishGroupV3();
    }, [groupServiceV3, identity, publishGroupV3, identitySyncService]);

    const disableParticipantV3 = useCallback(async (groupId: GroupId, participantId: string) => {
        if (!identity) throw new Error('Identity not ready');
        if (await identitySyncService?.isRevoked()) throw new Error('Current device is revoked');
        await groupServiceV3.disableParticipantSlot(groupId, identity.device.deviceKeyPair, participantId, 'Removed by group creator');
        await publishGroupV3();
    }, [groupServiceV3, identity, publishGroupV3, identitySyncService]);

    const resetParticipantV3 = useCallback(async (groupId: GroupId, participantId: string) => {
        if (!identity) throw new Error('Identity not ready');
        if (await identitySyncService?.isRevoked()) throw new Error('Current device is revoked');
        await groupServiceV3.resetParticipantSlot(groupId, identity.device.deviceKeyPair, participantId, 'Previous identity was lost');
        await publishGroupV3();
    }, [groupServiceV3, identity, publishGroupV3, identitySyncService]);

    const getAuthorizedDevicesV3 = useCallback(async () => {
        const devices = new Map<string, { name: string; groups: GroupId[] }>();
        if (!identity || !identitySyncService) return devices;
        const directory = projectIdentityDirectory(await identitySyncService.records());
        for (const [key, name] of directory.devices) {
            if (!directory.revokedDevices.has(key)) devices.set(key, { name, groups: [] });
        }
        for (const groupId of await groupServiceV3.getGroupIds()) {
            const state = await groupServiceV3.getGroupState(groupId);
            if (!state) continue;
            for (const device of Object.values(state.devices)) {
                if (device.ownerRootPublicKey !== identity.rootKeyPair.publicKey || device.status !== 'active' || directory.revokedDevices.has(device.devicePublicKey)) continue;
                const current = devices.get(device.devicePublicKey) ?? { name: device.deviceName, groups: [] };
                current.groups.push(groupId as GroupId);
                devices.set(device.devicePublicKey, current);
            }
        }
        return devices;
    }, [groupServiceV3, identity, identitySyncService]);

    const revokeDeviceV3 = useCallback(async (devicePublicKey: string) => {
        if (!identity) throw new Error('Identity not ready');
        if (await identitySyncService?.isRevoked()) throw new Error('Current device is revoked');
        await identitySyncService?.revokeDevice(devicePublicKey);
        await refreshGroups();
        void synchronizeIdentityV3();
    }, [identity, identitySyncService, refreshGroups, synchronizeIdentityV3]);

    useEffect(() => {
        if (!identity || !storageReady) return;
        return syncLifecycle.subscribe(() => void synchronizeIdentityV3());
    }, [identity, storageReady, syncLifecycle, synchronizeIdentityV3]);

    useEffect(() => {
        if (identity) queueMicrotask(() => void refreshGroups());
    }, [identity, refreshGroups]);

    const value: AppContextValue = {
        identity,
        createIdentity,
        updateIdentity,
        isOnboarded: identity !== null,
        identityReady,
        currentDeviceRevoked,
        groups,
        refreshGroups,
        setArchived,
        getGroupStateV3,
        createParticipantSlotV3,
        issueInviteV3,
        revokeOpenInvitesV3,
        prepareInviteV3,
        claimInviteV3,
        applyChanges,
        createExpenseV3,
        correctExpenseV3,
        voidExpenseV3,
        createSettlementV3,
        renameParticipantV3,
        disableParticipantV3,
        resetParticipantV3,
        getAuthorizedDevicesV3,
        revokeDeviceV3,
        syncStatus,
        groupsWaitingForHistory,
        deleteGroup,
        importIdentityFromJson,
        exportIdentityBackup,
        createGroup,
        lastUpdate,
        persistenceWarning,
        persistenceStatus,
        protectStorage,
        preferredRelayUrl,
        setPreferredRelayUrl,
        deleteIdentity,
    };

    return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

// ─── Hook ───

export function useApp(): AppContextValue {
    const ctx = useContext(AppContext);
    if (!ctx) throw new Error('useApp must be used within AppProvider');
    return ctx;
}
