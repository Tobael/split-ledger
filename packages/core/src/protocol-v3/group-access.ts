import { generateRandomBytes } from '../crypto.js';
import type { InvitePayloadV3 } from './invite.js';
import { groupAccessV3Schema, type GroupAccessV3 } from './storage.js';

function base64UrlEncode(bytes: Uint8Array): string {
    let base64: string;
    if (typeof Buffer !== 'undefined') base64 = Buffer.from(bytes).toString('base64');
    else base64 = btoa(String.fromCharCode(...bytes));
    return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function createGroupAccessV3(groupId: string, relayUrl: string): GroupAccessV3 {
    return groupAccessV3Schema.parse({
        groupId,
        relayUrl,
        relayGroupCapability: base64UrlEncode(generateRandomBytes(32)),
        groupSecret: base64UrlEncode(generateRandomBytes(32)),
        relayCipherVersion: 1,
    });
}

export function groupAccessFromInviteV3(invite: InvitePayloadV3): GroupAccessV3 {
    return groupAccessV3Schema.parse({
        groupId: invite.groupId,
        relayUrl: invite.relayUrl,
        relayGroupCapability: invite.relayGroupCapability,
        groupSecret: invite.groupSecret,
        relayCipherVersion: invite.relayCipherVersion,
        ...(invite.relayCipherVersion === 2 ? {
            relayNamespaceId: invite.relayNamespaceId, keyEpoch: invite.keyEpoch, rotationOperationId: invite.rotationOperationId,
        } : {}),
    });
}
