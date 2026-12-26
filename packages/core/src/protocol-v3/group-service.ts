import type { SigningKeyPair } from '../types.js';
import {
    authorizeDeviceCommandV3,
    mergeFrontierV3,
    claimReusableParticipantSlotCommandV3,
    correctExpenseCommandV3,
    createExpenseCommandV3,
    createGroupCommandV3,
    createParticipantSlotCommandV3,
    createSettlementCommandV3,
    disableParticipantSlotCommandV3,
    issueEncryptedInviteCommandV3,
    renameParticipantSlotCommandV3,
    resetParticipantSlotCommandV3,
    revokeClaimCapabilityCommandV3,
    revokeDeviceCommandV3,
    voidExpenseCommandV3,
    type CreateGroupCommandV3,
    type IssueEncryptedInviteCommandV3,
    type IssuedEncryptedInviteV3,
} from './commands.js';
import { assertRotatedAccessV3 } from './key-rotation.js';
import { rotationChainV3 } from './rotation-policy.js';
import { parseInviteV3 } from './invite.js';
import { hasOpenBalance } from '../balance.js';
import { deriveGroupStateV3, projectGroupStateV3, type GroupStateV3 } from './projector.js';
import { selectValidOperationsV3 } from './authorization.js';
import { signedOperationV3Schema, type ExpenseDataV3, type SignedOperationV3 } from './schemas.js';
import type { OperationStorageV3 } from './storage.js';

type CreateStoredGroupV3 = Omit<CreateGroupCommandV3, 'creator'> & { creator: SigningKeyPair };
type IssueStoredInviteV3 = Omit<IssueEncryptedInviteCommandV3, 'history' | 'actor'> & {
    actor: SigningKeyPair;
};

/** Validated protocol-v3 application service over a durable operation set. */
export class GroupServiceV3 {
    constructor(private readonly storage: OperationStorageV3) {}

    async createGroup(command: CreateStoredGroupV3): Promise<GroupStateV3> {
        const operation = createGroupCommandV3(command);
        await this.storage.putOperation(operation);
        return deriveGroupStateV3([operation]);
    }

    async getOperations(groupId: string): Promise<SignedOperationV3[]> {
        return this.storage.getOperations(groupId);
    }

    async getGroupState(groupId: string): Promise<GroupStateV3 | null> {
        const history = await this.storage.getOperations(groupId);
        return history.length > 0 ? deriveGroupStateV3(history) : null;
    }

    async getGroupIds(): Promise<string[]> {
        return this.storage.getGroupIds();
    }

    async acceptOperations(groupId: string, values: readonly unknown[]): Promise<GroupStateV3> {
        const incoming = values.map((value) => signedOperationV3Schema.parse(value));
        if (incoming.some((operation) => operation.groupId !== groupId)) {
            throw new Error('Remote operation belongs to another group');
        }
        const local = await this.storage.getOperations(groupId);
        const union = new Map(local.map((operation) => [operation.operationId, operation]));
        for (const operation of incoming) union.set(operation.operationId, operation);
        const accepted = [...union.values()];
        const state = deriveGroupStateV3(accepted);
        await this.storage.putOperations(incoming);
        return state;
    }

    async acceptRemoteOperations(groupId: string, incoming: readonly SignedOperationV3[]) {
        const local = await this.storage.getOperations(groupId);
        const known = new Set(local.map(operation => operation.operationId));
        const { operations, missingHistory } = selectValidOperationsV3(groupId, local, incoming);
        const state = operations.length ? projectGroupStateV3(operations) : null;
        await this.storage.putOperations(operations.filter(operation => !known.has(operation.operationId)));
        return { state, waitingForHistory: missingHistory || !state };
    }

    async authorizeDevice(
        groupId: string,
        actor: SigningKeyPair,
        device: SigningKeyPair,
        deviceName: string,
        keyAgreementPublicKey: string,
    ): Promise<SignedOperationV3> {
        return this.commit(groupId, actor, (history) => authorizeDeviceCommandV3(
            { history, actor }, device, deviceName, keyAgreementPublicKey,
        ));
    }

    async createParticipantSlot(
        groupId: string,
        actor: SigningKeyPair,
        displayName: string,
        participantId?: string,
    ): Promise<SignedOperationV3> {
        return this.commit(groupId, actor, (history) => createParticipantSlotCommandV3(
            { history, actor }, displayName, participantId,
        ));
    }

    async renameParticipantSlot(
        groupId: string,
        actor: SigningKeyPair,
        participantId: string,
        displayName: string,
    ): Promise<SignedOperationV3> {
        return this.commit(groupId, actor, (history) => renameParticipantSlotCommandV3(
            { history, actor }, participantId, displayName,
        ));
    }

    async disableParticipantSlot(
        groupId: string,
        actor: SigningKeyPair,
        participantId: string,
        reason?: string,
    ): Promise<SignedOperationV3> {
        return this.commit(groupId, actor, (history) => {
            if (hasOpenBalance(deriveGroupStateV3(history).balances, participantId)) {
                throw new Error('Participant has an open balance');
            }
            return disableParticipantSlotCommandV3({ history, actor }, participantId, reason);
        });
    }

    async resetParticipantSlot(
        groupId: string,
        actor: SigningKeyPair,
        participantId: string,
        reason?: string,
    ): Promise<SignedOperationV3> {
        return this.commit(groupId, actor, (history) => resetParticipantSlotCommandV3(
            { history, actor }, participantId, reason,
        ));
    }

    async issueInviteForGroup(
        groupId: string,
        command: IssueStoredInviteV3,
    ): Promise<IssuedEncryptedInviteV3> {
        const history = await this.mergeHistory(groupId, command.actor);
        const rotation = rotationChainV3(history).at(-1);
        if (rotation?.operationId !== command.rotationOperationId) throw new Error('Synchronize the current group key before creating an invitation');
        assertRotatedAccessV3({
            groupId, relayUrl: command.relayUrl, relayGroupCapability: command.relayGroupCapability,
            groupSecret: command.groupSecret, relayCipherVersion: command.relayCipherVersion,
            relayNamespaceId: command.relayNamespaceId, keyEpoch: command.keyEpoch, rotationOperationId: command.rotationOperationId,
        }, history);
        const issued = issueEncryptedInviteCommandV3({ ...command, history });
        await this.storage.putOperation(issued.operation);
        return issued;
    }

    async revokeInvite(groupId: string, actor: SigningKeyPair, capabilityId: string): Promise<SignedOperationV3> {
        return this.commit(groupId, actor, (history) => revokeClaimCapabilityCommandV3(
            { history, actor }, capabilityId,
        ));
    }

    async claimInvite(
        actor: SigningKeyPair,
        inviteUrl: string,
        selectedParticipantId?: string,
    ): Promise<SignedOperationV3> {
        const invite = parseInviteV3(inviteUrl);
        const participantId = invite.scope === 'targeted' ? invite.participantId : selectedParticipantId;
        if (!participantId) throw new Error('A participant slot must be selected for a generic invite');
        return this.commit(invite.groupId, actor, history =>
            claimReusableParticipantSlotCommandV3({ history, actor }, invite, participantId));
    }

    async createExpense(
        groupId: string,
        actor: SigningKeyPair,
        expense: ExpenseDataV3,
        expenseId?: string,
    ): Promise<SignedOperationV3> {
        return this.commit(groupId, actor, (history) => createExpenseCommandV3(
            { history, actor }, expense, expenseId,
        ));
    }

    async correctExpense(
        groupId: string,
        actor: SigningKeyPair,
        expenseId: string,
        expense: ExpenseDataV3,
        reason: string,
    ): Promise<SignedOperationV3> {
        return this.commit(groupId, actor, (history) => correctExpenseCommandV3(
            { history, actor }, expenseId, expense, reason,
        ));
    }

    async voidExpense(
        groupId: string,
        actor: SigningKeyPair,
        expenseId: string,
        reason?: string,
    ): Promise<SignedOperationV3> {
        return this.commit(groupId, actor, (history) => voidExpenseCommandV3(
            { history, actor }, expenseId, reason,
        ));
    }

    async createSettlement(
        groupId: string,
        actor: SigningKeyPair,
        from: string,
        to: string,
        amountMinorUnits: number,
        currency: string,
        settlementId?: string,
    ): Promise<SignedOperationV3> {
        return this.commit(groupId, actor, (history) => {
            const balances = deriveGroupStateV3(history).balances[currency];
            if (amountMinorUnits > -(balances?.[from] ?? 0) || amountMinorUnits > (balances?.[to] ?? 0)) {
                throw new Error('Payment exceeds the open balance');
            }
            return createSettlementCommandV3({ history, actor }, from, to, amountMinorUnits, currency, settlementId);
        });
    }

    async revokeDevice(
        groupId: string,
        actor: SigningKeyPair,
        ownerRootPublicKey: string,
        devicePublicKey: string,
        reason?: string,
    ): Promise<SignedOperationV3> {
        return this.commit(groupId, actor, (history) => revokeDeviceCommandV3(
            { history, actor }, ownerRootPublicKey, devicePublicKey, reason,
        ));
    }

    async deleteGroup(groupId: string): Promise<void> {
        await this.storage.deleteGroup(groupId);
    }

    private async requireHistory(groupId: string): Promise<SignedOperationV3[]> {
        const history = await this.storage.getOperations(groupId);
        if (history.length === 0) throw new Error('Group history is unavailable');
        return history;
    }

    private async mergeHistory(groupId: string, actor: SigningKeyPair): Promise<SignedOperationV3[]> {
        const history = await this.requireHistory(groupId);
        const merges = mergeFrontierV3({ history, actor });
        for (const merge of merges) await this.storage.putOperation(merge);
        return [...history, ...merges];
    }

    private async commit(
        groupId: string,
        actor: SigningKeyPair,
        build: (history: readonly SignedOperationV3[]) => SignedOperationV3,
    ): Promise<SignedOperationV3> {
        const history = await this.mergeHistory(groupId, actor);
        const operation = build(history);
        await this.storage.putOperation(operation);
        return operation;
    }
}
