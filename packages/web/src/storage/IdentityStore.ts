import type { DeviceIdentity, RootIdentity, GroupAccessV3 } from '@fair-money/core';

export interface StoredRootIdentity extends RootIdentity { directoryAccess: GroupAccessV3 }
export interface StoredIdentity { root: StoredRootIdentity; device: DeviceIdentity }

export interface IdentityStore {
    loadIdentity(): Promise<StoredIdentity | null>;
    saveIdentity(identity: StoredIdentity): Promise<void>;
}
