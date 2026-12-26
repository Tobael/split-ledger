import { gcm } from '@noble/ciphers/aes';
import { z } from 'zod';

import { generateRandomBytes } from '../crypto.js';
import { decodeBase64Url, encodeBase64Url } from '../encoding.js';
import { decodeInvitePayload, encodeInvitePayload } from './invite-cbor.js';
import { claimCapabilityScopeV3Schema } from './schemas.js';

const INITIAL_PREFIX = '9.';
const ROTATED_PREFIX = '10.';
const INITIAL_AAD = new TextEncoder().encode('fair-money:invite:9:aes-256-gcm:cbor');
const ROTATED_AAD = new TextEncoder().encode('fair-money:invite:10:aes-256-gcm:cbor');
const MAX_TOKEN_LENGTH = 16_384;
const NONCE_LENGTH = 12;
const base64Secret = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

function secureOrLoopback(url: URL, secureProtocols: readonly string[]): boolean {
    if (url.username || url.password) return false;
    return secureProtocols.includes(url.protocol)
        || (['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
            && ((url.protocol === 'http:' && secureProtocols.includes('https:'))
                || (url.protocol === 'ws:' && secureProtocols.includes('wss:'))));
}

export const invitePayloadV3Schema = z.object({
    protocolVersion: z.literal(3),
    groupId: z.string().uuid().regex(/^[0-9a-f-]+$/),
    relayUrl: z.string().url().refine((value) => !new URL(value).hash && secureOrLoopback(new URL(value), ['https:', 'wss:']), {
        message: 'Relay URL must use HTTPS or WSS',
    }),
    relayGroupCapability: base64Secret,
    groupSecret: base64Secret,
    relayCipherVersion: z.union([z.literal(1), z.literal(2)]),
    relayNamespaceId: z.string().uuid().optional(),
    keyEpoch: z.number().int().positive().safe().optional(),
    rotationOperationId: z.string().regex(/^[0-9a-f]{64}$/).optional(),
    scope: claimCapabilityScopeV3Schema,
    participantId: z.string().uuid().regex(/^[0-9a-f-]+$/).optional(),
    capabilityId: z.string().uuid().regex(/^[0-9a-f-]+$/),
    claimSecret: base64Secret,
    issueOperationId: z.string().regex(/^[0-9a-f]{64}$/),
    displayExpiresAt: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),
}).strict().superRefine((invite, context) => {
    const rotated = invite.relayCipherVersion === 2;
    if (rotated !== Boolean(invite.relayNamespaceId && invite.keyEpoch && invite.rotationOperationId)
        || (!rotated && (invite.relayNamespaceId || invite.keyEpoch || invite.rotationOperationId))) {
        context.addIssue({ code: 'custom', message: 'Invalid invitation key epoch' });
    }
    if ((invite.scope === 'targeted') !== Boolean(invite.participantId)) {
        context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['participantId'],
            message: 'Targeted invites require exactly one participant ID',
        });
    }
});

export type InvitePayloadV3 = z.infer<typeof invitePayloadV3Schema>;

export interface EncryptedInviteV3 {
    url: string;
    token: string;
    decryptionKey: string;
}

export class InviteParseError extends Error {
    readonly reason: 'missing-key' | 'invalid' | 'unsupported-version';

    constructor(reason: 'missing-key' | 'invalid' | 'unsupported-version') {
        super(reason === 'missing-key'
            ? 'Invite link is missing its decryption key'
            : reason === 'unsupported-version' ? 'Unsupported invite version. Update Fair Money.' : 'Invalid or tampered protocol v3 invite');
        this.name = 'InviteParseError';
        this.reason = reason;
    }
}

function inviteParts(input: string): { token: string; key: string | null } {
    try {
        const url = new URL(input);
        if (!secureOrLoopback(url, ['https:'])) throw new Error('Join URL must use HTTPS');
        const match = url.pathname.match(/^\/invite\/([^/]+)\/?$/);
        const key = new URLSearchParams(url.hash.slice(1)).get('key');
        if (!match?.[1]) throw new Error('Missing invite ciphertext');
        return { token: decodeURIComponent(match[1]), key };
    } catch (error) {
        if (input.includes('://')) throw error;
        const [token, fragment = ''] = input.split('#', 2);
        const key = new URLSearchParams(fragment).get('key');
        if (!token) throw new Error('Missing invite ciphertext');
        return { token, key };
    }
}

/**
 * Encrypt an invite. The HTTPS path contains only ciphertext; its AES key is in
 * the fragment, which browsers do not send to the static join server.
 */
export function createInviteV3(
    payload: InvitePayloadV3,
    joinBaseUrl: string,
): EncryptedInviteV3 {
    const parsed = invitePayloadV3Schema.parse(payload);
    const base = new URL(joinBaseUrl);
    if (!secureOrLoopback(base, ['https:'])) throw new Error('Join URL must use HTTPS');
    const key = generateRandomBytes(32);
    const nonce = generateRandomBytes(NONCE_LENGTH);
    const ciphertext = gcm(key, nonce, parsed.relayCipherVersion === 2 ? ROTATED_AAD : INITIAL_AAD).encrypt(encodeInvitePayload(parsed));
    const encrypted = new Uint8Array(nonce.length + ciphertext.length);
    encrypted.set(nonce);
    encrypted.set(ciphertext, nonce.length);
    const token = (parsed.relayCipherVersion === 2 ? ROTATED_PREFIX : INITIAL_PREFIX) + encodeBase64Url(encrypted);
    if (token.length > MAX_TOKEN_LENGTH) throw new Error('Invite link is too long');
    const decryptionKey = encodeBase64Url(key);
    const url = new URL(`/invite/${encodeURIComponent(token)}`, base);
    url.hash = new URLSearchParams({ key: decryptionKey }).toString();
    return { url: url.toString(), token, decryptionKey };
}

/** Decrypt and strictly validate a full HTTPS invite URL or compact token reference. */
export function parseInviteV3(input: string): InvitePayloadV3 {
    try {
        const { token, key } = inviteParts(input.trim());
        if (token.length > MAX_TOKEN_LENGTH) throw new Error('Invite link is too long');
        const rotated = token.startsWith(ROTATED_PREFIX);
        if (!rotated && !token.startsWith(INITIAL_PREFIX)) throw new InviteParseError('unsupported-version');
        const encrypted = decodeBase64Url(token.slice((rotated ? ROTATED_PREFIX : INITIAL_PREFIX).length));
        if (encrypted.length < NONCE_LENGTH + 16) throw new Error('Invalid encrypted invite length');
        if (!key) throw new InviteParseError('missing-key');
        const keyBytes = decodeBase64Url(key);
        if (keyBytes.length !== 32) {
            throw new Error('Invalid encrypted invite length');
        }
        const plaintext = gcm(
            keyBytes,
            encrypted.slice(0, NONCE_LENGTH),
            rotated ? ROTATED_AAD : INITIAL_AAD,
        ).decrypt(encrypted.slice(NONCE_LENGTH));
        const parsed = invitePayloadV3Schema.parse(decodeInvitePayload(plaintext, rotated));
        return parsed;
    } catch (error) {
        if (error instanceof InviteParseError) throw error;
        throw new InviteParseError('invalid');
    }
}
