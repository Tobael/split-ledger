import { describe, expect, it } from "vitest";
import { createDeviceIdentity, createRootIdentity, deviceKeyAgreementPublicKey } from "../identity.js";
import { generateKeyPair, sign, verify } from "../crypto.js";

 describe("identity", () => {
    it("creates a root identity with a fresh signing key", () => {
        const identity = createRootIdentity("Alice");
        expect(identity.displayName).toBe("Alice");
        expect(/^ml-dsa-65:[A-Za-z0-9_-]{2603}$/.test(identity.rootKeyPair.publicKey)).toBe(true);
        expect(/^ml-dsa-65:[A-Za-z0-9_-]{43}$/.test(identity.rootKeyPair.secretKey)).toBe(true);
        expect(identity.createdAt).toBeGreaterThan(0);
    });

    it("creates a distinct device key owned by the root identity", () => {
        const root = createRootIdentity("Alice");
        const device = createDeviceIdentity(root.rootKeyPair, "Alice phone");
        expect(device.deviceName).toBe("Alice phone");
        expect(device.rootPublicKey).toBe(root.rootKeyPair.publicKey);
        expect(/^ml-dsa-65:[A-Za-z0-9_-]{2603}$/.test(device.deviceKeyPair.publicKey)).toBe(true);
        expect(device.deviceKeyPair.publicKey).not.toBe(root.rootKeyPair.publicKey);
    });

    it('enrolls a distinct device under an existing ML-DSA root', () => {
        const root = generateKeyPair();
        const device = createDeviceIdentity(root, 'Existing identity');
        const message = new TextEncoder().encode('test');
        expect(device.deviceKeyPair.publicKey.startsWith('ml-dsa-65:')).toBe(true);
        expect(verify(message, sign(message, device.deviceKeyPair.secretKey), device.deviceKeyPair.publicKey)).toBe(true);
    });
});

it('creates independent device key-establishment credentials and preserves them on reload', () => {
    const root = createRootIdentity('Alice');
    const first = createDeviceIdentity(root.rootKeyPair, 'Phone');
    const second = createDeviceIdentity(root.rootKeyPair, 'Browser');
    expect(deviceKeyAgreementPublicKey(first)).toMatch(/^ml-kem-768:/);
    expect(deviceKeyAgreementPublicKey(first)).not.toBe(deviceKeyAgreementPublicKey(second));
    expect(deviceKeyAgreementPublicKey(structuredClone(first))).toBe(deviceKeyAgreementPublicKey(first));
});
