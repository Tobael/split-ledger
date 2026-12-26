// Shared protocol primitives.

export type PublicKey = string & { readonly __brand: "PublicKey" };
export type SecretKey = string & { readonly __brand: "SecretKey" };
export type Signature = string & { readonly __brand: "Signature" };
export type Hash = string & { readonly __brand: "Hash" };
export type GroupId = string & { readonly __brand: "GroupId" };


export interface SigningKeyPair {
    publicKey: PublicKey;
    secretKey: SecretKey;
}

export interface RootIdentity {
    rootKeyPair: SigningKeyPair;
    displayName: string;
    createdAt: number;
}

export interface DeviceIdentity {
    deviceKeyPair: SigningKeyPair;
    keyAgreementSeed: string;
    rootPublicKey: PublicKey;
    deviceName: string;
}
