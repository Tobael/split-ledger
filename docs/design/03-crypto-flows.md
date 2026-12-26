# Cryptographic flows

To synchronize a shared expense securely, the client authenticates its author and protects its contents while they pass through the relay. The signing key proves the origin of the operation, the group encryption key protects its contents, and the invitation capability grants permission to claim an eligible participant slot, once for targeted invitations or by multiple roots for reusable open links. These keys have distinct purposes.

## Primitives

| Purpose | Primitive |
|---|---|
| Identity and device signatures | ML-DSA-65 (FIPS 204) |
| Device key agreement | ML-KEM-768 (FIPS 203) |
| Operation identifiers and commitments | SHA-256 |
| Relay payload encryption | AES-256-GCM |
| Group-key derivation | HKDF-SHA-256 |
| Randomness | Platform cryptographic random source |
| Invitation encoding | Versioned CBOR (RFC 8949), AES-256-GCM |

[Cryptographic agility and key rotation](15-cryptographic-agility.md) describes the credential model and future rotation.

Canonical encoding must be versioned and covered by cross-platform test vectors. JSON property order must not implicitly define signed bytes.

## Identity creation

```mermaid
sequenceDiagram
    participant Client
    participant SecureStore
    Client->>Client: Generate root key pair
    Client->>Client: Generate independent signing and key-agreement keys
    Client->>Client: Root and device sign authorization
    Client->>SecureStore: Store private material
```

Keys are persisted in the browser or installed PWA’s IndexedDB store. The client requests persistent storage and supports encrypted identity backup.

## Operation signing

1. Validate the command and payload.
2. Build unsigned versioned content including parent frontier.
3. Canonically encode it.
4. Hash it into `operationId`.
5. Sign the canonical operation with the authorized ML-DSA-65 device key and the domain prefix.
6. Persist before attempting network publication.

## Participant claims

```mermaid
sequenceDiagram
    actor Creator
    participant CreatorClient
    participant RecipientClient
    participant Relay
    Creator->>CreatorClient: Issue targeted or generic invite
    CreatorClient->>CreatorClient: Generate scoped capability material
    CreatorClient->>Relay: Publish encrypted issue operation
    CreatorClient-->>RecipientClient: Share HTTPS invite with secret
    RecipientClient->>RecipientClient: Generate or load identity
    RecipientClient->>RecipientClient: Verify scope and select allowed slot
    RecipientClient->>RecipientClient: Sign claim with bound capability proof
    RecipientClient->>Relay: Publish encrypted signed claim
    RecipientClient->>RecipientClient: Enroll device
```

Targeted and reusable claims use a dedicated ML-DSA-65 public verification key and a bound signature proof, with the signing seed retained in the encrypted invitation. The signed claim immediately grants membership. The creator can revoke reusable links without disturbing accepted participant bindings. Replacing a targeted invitation revokes its outstanding predecessor.

## Relay encryption

Each operation is encrypted with a group key and a fresh random nonce. Relay envelopes authenticate the version, group UUID, record ID and current namespace context.

Each group receives independent random `groupSecret` and `relayGroupCapability` values. Following removal, the coordinator generates fresh values and a fresh namespace, wraps them per remaining ML-KEM-768 device credential, and signs the epoch transition. The predecessor namespace receives the signed transition and its prior causal frontier. New operations use the current epoch. Platform storage persists them separately from the signed operation set. They must never be derived from the public group ID. Persistent storage reduces automatic eviction when granted, while the browser context remains the security boundary.

## Credential rotation

Device transfer, encrypted export/import, and creator-authorized participant reassignment retain separate security semantics. Group-key epochs support membership changes. Identity-wide root credential and directory-key rotation remain target work described in [cryptographic agility](15-cryptographic-agility.md).
