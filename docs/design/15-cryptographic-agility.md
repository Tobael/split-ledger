# Cryptographic agility and key rotation

Protocol v3 uses ML-DSA-65 for roots, devices and invitation proofs, ML-KEM-768 for device key agreement, SHA-256 for operation IDs and AES-256-GCM for ciphertext. The [protocol specification](../protocol/v3/README.md) defines authenticated domains, encodings and interoperability vectors.

## Current implementation

Each device has an independent random ML-DSA signing seed and an independent ML-KEM-768 key-generation seed. The owning root signs group authorization, including the key agreement credential, and the device signs proof of possession. An identity transfer enrolls a fresh device with a new pair of credentials. Password-encrypted backups include the root identity, directory and retained signed group histories.

Each group has authenticated relay access with an initial encryption epoch. Participant removal and slot reset change write authorization immediately through signed causal cutoffs. The designated creator device distributes fresh group and relay secrets once every remaining claimed member has an eligible credential. A signed commit binds the new epoch, namespace, commitment and predecessor. Recipients validate and unwrap their individual key material.

The local store commits prepared rotations and replacement access atomically. A member can recover a missed transition through another device retaining the predecessor epoch. Fresh operations are published only under current access once rotation is known. A relay can delay, omit, replay or reorder ciphertext even when it cannot forge valid operations.

## Remaining limitations and future rotation

- Root identity and device authorization currently use public keys as identifiers. A future stable identity ID and signed credential transition must preserve the accepted v3 history and participant slots.
- Revoking an enrolled device does not retire a root secret already held by that device. Identity-wide private directory-key rotation and root credential retirement require an authenticated migration.
- Group confidentiality advances when key rotation is established and learned by a device. Previously downloaded ciphertext remains readable to holders of its epoch key.
- Future algorithm or digest changes require authenticated version selection, durable checkpoint anchors, deterministic conflict rules, and tests for interrupted and concurrent transitions, late offline operations and dishonest relays.
- Independent cryptographic and protocol review remains outstanding.

Intentional device transfer and identity export/import remain supported. There is no group-assisted or threshold recovery ceremony.
