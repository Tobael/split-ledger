export type {
    DeviceIdentity,
    SigningKeyPair,
    GroupId,
    Hash,
    PublicKey,
    RootIdentity,
    SecretKey,
    Signature,
} from "./types.js";

export {
    canonicalize,
    generateKeyPair,
    generateRandomBytes,
    hash,
    sign,
    verify,
} from "./crypto.js";

export { createDeviceIdentity, createRootIdentity, deviceKeyAgreementPublicKey, identityKeyPairSchema, rootIdentitySchema, deviceIdentitySchema } from './identity.js';
export { computeSettlements, hasOpenBalance, type Settlement } from "./balance.js";
export {
    encryptForRelay,
    decryptFromRelay,
    createRecordCipher,
    RelayTransport,
} from "./sync/index.js";
export type {
    Transport,
    TransportEntry,
    OnEntryHandler,
    OnConnectionStateHandler,
    RelayTransportOptions,
} from "./sync/index.js";
export * from "./protocol-v3/index.js";
export { exchangeEncryptedSet, createRelayForAccess } from './sync/encrypted-set.js';
