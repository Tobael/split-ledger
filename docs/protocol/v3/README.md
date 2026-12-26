# Fair Money protocol v3 draft

Status: normative draft for implementation and interoperability testing.

The keywords MUST, MUST NOT, REQUIRED, SHOULD, SHOULD NOT, and MAY are normative.

## Encodings and identifiers

- JSON objects MUST be serialized with RFC 8785 JSON Canonicalization Scheme and UTF-8.
- Integers MUST be within JavaScript's safe integer range. Floating-point amounts are forbidden.
- Operation IDs and commitments MUST be lowercase hexadecimal. ML-DSA-65 public keys and signatures use the literal prefix `ml-dsa-65:` followed by canonical unpadded base64url (1952 and 3309 bytes respectively).
- Group, participant, capability, expense, and device IDs MUST be lowercase UUID strings.
- Parent arrays MUST be sorted lexicographically, contain no duplicates, and contain only the current known frontier.
- Unknown fields MUST be rejected in protocol v3 signed objects.

## Signed operation

An unsigned operation contains exactly:

```ts
interface UnsignedOperation {
  protocolVersion: 3;
  signatureSuite: 'ml-dsa-65';
  groupId: string;
  parents: string[];
  lamportClock: number;
  createdAt: number;
  actorPublicKey: string;
  payload: OperationPayload;
}
```

The operation ID is lowercase hexadecimal SHA-256 of the RFC 8785 bytes. A transmitted operation adds exactly `operationId` and `signature`.

- With `signatureSuite: "ml-dsa-65"`, the actor key and signature MUST use the ML-DSA-65 encodings. The signed message is the UTF-8 prefix `fair-money:v3:operation:ml-dsa-65:` followed by the complete RFC 8785 bytes of the unsigned operation. Use pure ML-DSA-65 (FIPS 204), with the empty FIPS context. Signature verification MUST reject a key, suite, or signature mismatch. Operation IDs and parent references retain their existing sizes and interpretation.

All root and device credentials use ML-DSA-65. The new protocol generation begins with fresh identities and groups.

`GroupCreated` MUST have no parents and clock zero. Every other operation MUST have at least one parent and its clock MUST equal one plus the maximum parent clock. `createdAt` is advisory and MUST NOT determine authorization. `GroupCreated.expenseEditPolicy` fixes edit authorization for the lifetime of the group; when omitted it is `collaborative`.

## Operation graph and replay

```mermaid
flowchart LR
    Root[GroupCreated] --> A[Concurrent operation A]
    Root --> B[Concurrent operation B]
    A --> Merge[Later operation with frontier parents]
    B --> Merge
```

Clients validate parents before children. A deterministic topological order uses `(lamportClock ascending, operationId ascending)` with ASCII code-unit comparison for simultaneously eligible operations. The graph, rather than this presentation order, determines causality.

When more than 32 heads exist, signed `HistoryMerged` operations join batches of at most 32 parents without changing domain state. Two operations are concurrent when neither is an ancestor of the other. Clients MUST retain valid concurrent operations.

Projection inputs are operations that have already passed schema, hash, signature, causal, and authorization validation. Projection conflict rules MUST NOT turn an invalid operation into an accepted one.

## Participant slots

`GroupCreated` creates and claims the creator slot for the root key that signed it. Expenses refer to participant IDs, never keys.

The initial creator-only administrative policy is:

- Only the creator root or its authorized devices may create, rename, disable, or reset slots.
- Only the creator may issue or revoke claim capabilities.
- A slot claim requires an active capability proof and a claimant root signature. A `targeted` capability fixes one slot. A `any-unclaimed-slot-reusable` capability permits multiple distinct identities to select available slots until the creator revokes it.
- A reset removes the old key binding prospectively; it never changes historical expenses.
- A reset invalidates all earlier claim capabilities for that slot; a replacement invite MUST use a capability issued after the reset.

## Claim capability lifecycle

```mermaid
stateDiagram-v2
    [*] --> Active: ClaimCapabilityIssued
    Active --> Revoked: ClaimCapabilityRevoked
    Active --> Consumed: Single-use claim
    Active --> Active: Reusable claim
    Revoked --> [*]
    Consumed --> [*]
```


For a proof-backed targeted or reusable invitation, generate a dedicated ML-DSA-65 key pair from a random 32-byte seed. The encrypted invitation carries the seed in `claimSecret`. The signed issue has the intended scope, `secretCommitment` equal to `SHA-256(seedBytes)`, and `proofPublicKey` equal to the explicitly tagged ML-DSA-65 public key. The seed remains outside the operation history.

A proof-backed `ParticipantSlotClaimed` operation contains `issueOperationId` and `claimProof`, with no `claimSecret` field. `claimProof` is an ML-DSA-65 signature, encoded using the existing tagged signature format, on the RFC 8785 canonical JSON object with exactly these fields:

| Field | Value |
|---|---|
| `domain` | `fair-money:v3:reusable-claim:ml-dsa-65:1` |
| `groupId` | Group UUID |
| `issueOperationId` | Exact signed issue operation ID |
| `capabilityId` | Capability UUID |
| `participantId` | Chosen slot UUID |
| `claimantRootPublicKey` | Claimant's root public key |

The signed issue authorizes the recipient to claim an eligible slot. The claimant root signs the complete claim operation. A valid claim assigns the slot immediately and consumes a targeted capability. The new member can authorize a device with its own possession proof. Validators select the causal issue and verify the proof against its signed public key. Clients verify the invite seed commitment and its derived public key before offering a claim. The proof cannot be reused for a different group, issue, slot or claimant. ML-DSA-65 uses the existing signing implementation ([FIPS 204](https://csrc.nist.gov/pubs/fips/204/final)).

A reusable capability remains active even when every slot is claimed. It cannot authorize a claim without an eligible unclaimed slot. Later-created slots are eligible, and the same link becomes usable again. Slots explicitly reset after the issue require a new capability, including when the old capability is reusable. The creator may revoke the link at any time, including when the group is full. A root already controlling an active slot cannot claim an additional slot using a reusable capability. A causally repeated capability ID is invalid.

A claim MUST causally descend from its issue and MUST NOT causally descend from a revocation. A single-use capability rejects further claims after a causally known use. Concurrent claims for a slot or by one root resolve in ascending `(lamportClock, operationId)` order. Losing claims remain in the signed history without granting membership. An invitation issued before a slot reset cannot authorize that slot.

An optional `displayExpiresAt` is advisory metadata. Authorization uses the signed history instead of wall-clock time. Persistent open invitations are bearer capabilities. Anyone holding the complete link can attempt to claim an eligible free spot using a new root identity. Group members retaining the link can share it, and revocation prevents future valid claims after it is causally known. Previously obtained group data and encryption access remain subject to group-key rotation limitations.

## Authorization

| Payload | Required actor and causal conditions |
|---|---|
| `GroupCreated` | Creator root key; unique root operation |
| `ParticipantSlotCreated` | Creator-authorized key; unique participant ID |
| `ParticipantSlotRenamed` | Creator-authorized key; active slot exists |
| `ParticipantSlotDisabled` | Creator-authorized key; creator slot cannot be disabled |
| `ClaimCapabilityIssued` | Creator-authorized key; targeted slot or at least one generic candidate is unclaimed |
| `ClaimCapabilityRevoked` | Creator-authorized key; capability is active in causal state (reusable links can be revoked after claims) |
| `ParticipantSlotClaimed` | Claimant root key plus an applicable capability proof |
| `HistoryMerged` | Signed graph merge, no domain effect |
| `ParticipantSlotRestored` | Creator reopens a disabled slot without the previous identity binding |
| `ParticipantSlotReset` | Creator-authorized key; target is claimed and not creator |
| `ExpenseCreated` | Authorized device of an active claimed participant |
| `ExpenseCorrected` | Active claimed participant device allowed by the group's signed edit policy |
| `ExpenseVoided` | Active claimed participant device allowed by the group's signed edit policy |
| `SettlementVoided` | Active device of the original payer voids its own payment record |
| `SettlementCreated` | Authorized device of the paying participant; amount bounded by causal open balance under security policy 1 |
| `SettlementDisputed` | Authorized recipient device, referencing the original payment operation |
| `DeviceAuthorized` | Owning root key plus device possession signature under security policy 1 |
| `DeviceRevoked` | Owning root key or another already authorized owner device |

The product default remains provisional, but each group's selected policy is signed into `GroupCreated` so clients cannot diverge through local configuration.

## Expense projection

- Expense IDs are application UUIDs. Concurrent creations sharing one UUID remain distinct by authenticated creation operation ID.
- Corrections and voids reference the original creation operation ID.
- Among concurrent or sequential corrections, the greatest `(lamportClock, operationId)` is effective.
- Any accepted void makes the expense void. Protocol v3 has no unvoid operation.
- If projection metadata exposes one representative among multiple accepted voids, it uses the lowest `(lamportClock, operationId)`; this does not change the permanent void status.
- Corrections after a causally known void are invalid.
- Payer and every split participant MUST exist and be active in causal state.
- Shares MUST be non-negative safe integers whose sum equals the positive amount.
- Currency MUST be one uppercase ISO-style three-letter code; mixed-currency balance presentation is per currency.

- Optional `expenseDate` is a valid `YYYY-MM-DD` civil date. It does not determine authorization or operation order.
- `importedPayment: true` denotes a historical transfer represented as an expense with the entire share assigned to one other participant. It affects balances only and can be voided but cannot be corrected. It does not attest a native payer-signed settlement.
- `SettlementVoided.paymentOperationId` references a causal payment. Both payer slot and original identity must match. A known void prevents a second void. Concurrent voids take effect once.
- `ParticipantSlotRestored` starts a fresh slot epoch. Older invitations cannot claim that slot. History stays intact.

Settlements are evaluated in ascending `(lamportClock, operationId)` order using the outstanding balances at that point and the payment's causal history. A claim exceeding either open balance is retained with no financial effect. This applies to every group; `createdAt` never controls the cap. A later dispute or void reverses a counted claim without activating a previously uncounted claim. Causally excessive payments fail authorization. Concurrent claims that exceed the deterministic replay balance remain in history without financial effect.

## Device rules

Root keys identify people; device keys sign routine operations. All groups set `GroupCreated.securityVersion: 1`. Revocation and member removal sign causal cutoffs. Financial operations by the affected authority outside the cutoff have no balance effect. `DeviceAuthorized` requires both the root signature and the device possession signature over canonical JSON with domain `fair-money:v3:device-authorization:1` and fields `groupId`, `ownerRootPublicKey`, `devicePublicKey`, `deviceName`, and tagged ML-KEM-768 `keyAgreementPublicKey`. A previously used device key cannot be authorized again. Enrollment uses a fresh signing and independent key-agreement seed.

## Relay namespace admission

Relay capabilities authorize access to an existing opaque namespace but do not prove that a new namespace was created by Fair Money. When a relay responds with `ADMISSION_REQUIRED`, the client computes the announced leading-zero-bit SHA-256 proof over the versioned admission domain, group UUID, group capability, and hexadecimal nonce, then retries the rejected message with that nonce. The proof is required only while the namespace is unknown to that relay. It is an allocation-abuse control, not a group operation, identity credential, or content-validity proof.

## Relay envelope encryption


New namespaces set `relayCipherVersion: 1` in group access. For this version, HKDF-SHA-256 uses the same salt, a 32-byte group secret as input key material, and UTF-8 info `fair-money:v3:relay-cipher:1:aes-256-gcm` to derive a 32-byte key. Each envelope contains one version byte (`0x01`), a fresh 12-byte nonce, the AES-256-GCM ciphertext, and a 16-byte authentication tag. Its AAD is the UTF-8 string `fair-money:v3:relay-cipher:1:<groupId>:<operationId>`.

The retained group access selects the cipher version. Clients MUST reject unknown or conflicting versions and MUST NOT try another cipher on authentication failure. Retained epochs use their signed version and namespace. The relay continues to treat the frame as opaque bytes.

## Group key epochs and rotation

A creator device is designated by `GroupCreated.rotationCoordinatorDevicePublicKey`. If absent, the earliest proved creator device in causal replay is used. Revoking the coordinator transfers the role to the earliest privately authorized creator device in the revocation's causal state, or an eligible subsequent registration. Each member removal or reset of an occupied slot immediately changes financial authorization. The current coordinator creates a rotation when each remaining claimed root has at least one published, active ML-KEM-768 device credential.

The coordinator chooses a new random UUID namespace, a random rotation UUID, and independent 32-byte group-secret and relay-capability values. Concatenate group secret then relay capability and compute SHA-256 of those 64 bytes as `materialCommitment`. A `GroupKeyDistribution` operation contains `rotationId`, positive `epoch`, `relayNamespaceId`, `materialCommitment`, the prior `GroupKeyRotated` ID as `previousRotationId` for later epochs, and up to 16 recipient wraps. The `GroupKeyRotated` operation commits the same descriptor and references all distributions through its causal parents. The receiver verifies exactly one wrap for each eligible active device, with at least one device for every claimed root. The commit actor is the coordinator signing device.

Each wrap contains `recipientId` equal to SHA-256 of the UTF-8 device signing public key, the 1,088-byte ML-KEM-768 `kemCiphertext`, and the 92-byte AES-GCM `encryptedMaterial` frame (12-byte random nonce, encrypted 64-byte material, 16-byte tag), using canonical unpadded base64url for ciphertext fields. The public KEM key is 1,184 bytes and the device stores an independent 64-byte seed ([FIPS 203](https://csrc.nist.gov/pubs/fips/203/final)).

The wrap AAD is RFC 8785 canonical JSON of these fields: `domain: fair-money:v3:group-key-wrap:ml-kem-768:1`, `groupId`, `recipientId`, `rotationId`, `epoch`, `previousRotationId` (null in epoch 1), `relayNamespaceId`, and `materialCommitment`. Use the 32-byte ML-KEM shared secret as HKDF-SHA-256 input, the canonical AAD bytes as salt, and UTF-8 info `fair-money:v3:group-key-wrap:1`, obtaining a 32-byte AES key. After unwrapping, compare the SHA-256 material commitment with the signed descriptor. [RFC 5869](https://www.rfc-editor.org/rfc/rfc5869)

Access under a new epoch pins relay cipher version 2. Derive the AES key with HKDF-SHA-256 using the new group secret, UTF-8 salt `<groupId>:<epoch>:<relayNamespaceId>:<rotationOperationId>`, and UTF-8 info `fair-money:v3:relay-cipher:2:aes-256-gcm`. The envelope prefix is byte 2. AAD is `fair-money:v3:relay-cipher:2:<groupId>:<epoch>:<relayNamespaceId>:<rotationOperationId>:<operationId>`. The new relay namespace uses the independently generated new relay capability. The logical group UUID and signed operation IDs do not change.

The signed rotation revokes active capabilities issued before the transition. Prior access remains in local archives, restricted to republication of the transition and its prior causal frontier. Successor records are published under the new access. Concurrent unauthorized coordinator rotations outside a signed revocation cutoff are ineffective, and their descendant ciphertext is never republished under the predecessor key. The store commits locally prepared operations and access together while checking the retained frontier. A rotation that would require conflicting offline membership or device credentials waits for a consistent authenticated recipient set.

## Encrypted invitation package

The canonical invitation URL is `https://<join-domain>/invite/9.<ciphertext>#key=<decryption-key>` for the initial epoch or `https://<join-domain>/invite/10.<ciphertext>#key=<decryption-key>` after a key rotation.

- `<ciphertext>` is canonical unpadded base64url of a 12-byte nonce followed by AES-256-GCM ciphertext and its authentication tag.
- `<decryption-key>` is an independent random 32-byte AES key encoded as 43-character unpadded base64url.
- Format 9 authenticates the UTF-8 AAD `fair-money:invite:9:aes-256-gcm:cbor` and pins relay cipher version 1. Format 10 uses `fair-money:invite:10:aes-256-gcm:cbor`, pins relay cipher version 2 and appends the relay namespace UUID, positive key epoch and rotation operation hash.
- The decrypted bytes are a definite-length, deterministically encoded CBOR array (RFC 8949). UUIDs, hashes, and secrets are encoded as byte strings. The decoded logical payload MUST conform to `invite.schema.json`.
- The join host receives the ciphertext path but browsers do not send the fragment key in HTTP requests.
- Clients MUST preserve the fragment across cold start, warm start, copy/paste, and platform-link delivery.
- A missing fragment, authentication failure, unknown field, insecure join URL, or non-HTTPS/WSS relay URL MUST fail closed.

Invitation format 9 has these array positions. Format 10 appends three rotation fields:

| Index | Field | CBOR type |
|---:|---|---|
| 0 | Protocol version | Integer `3` |
| 1 | Claim scope | `0` targeted, `1` reusable open |
| 2 | Group UUID | 16 bytes |
| 3 | Relay URL | UTF-8 text |
| 4 | Relay capability | 32 bytes |
| 5 | Group secret | 32 bytes |
| 6 | Capability UUID | 16 bytes |
| 7 | Capability signing seed | 32 bytes |
| 8 | Issue operation ID | 32 bytes |
| 9 | Participant UUID | 16 bytes or null |
| 10 | Advisory expiration | Positive safe integer or null |
| 11 | Relay cipher version | Integer `1` (format 9) or `2` (format 10) |

Format 10 appends position 12 (16-byte relay namespace UUID), position 13 (positive safe-integer epoch) and position 14 (32-byte rotation operation ID).

Use network-order UUID and hash bytes, shortest CBOR integer and length encodings, and canonical unpadded base64url. Clients reject unsupported numeric prefixes and unversioned invitation tokens. Clients bound the encoded token to 16,384 characters.

The package contains the relay address and opaque relay-group capability, group encryption secret, capability scope and ID, claim secret, and issuing operation ID. A targeted package also contains its participant ID; a generic package omits it. `displayExpiresAt` remains advisory. After synchronization, the client MUST verify that the referenced issue operation matches the capability scope, optional target, ID, and SHA-256 commitment before publishing a claim. It also verifies the derived ML-DSA-65 public key against `proofPublicKey`. For a generic invite, the client presents currently unclaimed slots and includes the recipient's selection in the signed claim.

Fragment removal by a messenger or copy operation makes the link unusable but does not reveal its contents. The landing page therefore also needs an explicit full-link/code copy fallback.

## Versioning

- Protocol v3 signed objects require `protocolVersion: 3` and `signatureSuite: "ml-dsa-65"`.
- The relay WebSocket route is `/ws/v3`, and health and administration endpoints are under `/api/v3/`.
- Directory records use version 3. Encrypted identity transfer uses password envelope version 4 and snapshot version 4. Browser storage uses a distinct IndexedDB database.
- Clients reject unsupported major versions and formats.
- Future authenticated transitions must preserve accepted v3 history, slot identity, and supported device transfer.

## Files

- [Operation JSON Schema](operation.schema.json)
- [Decrypted invitation JSON Schema](invite.schema.json)
- [Canonicalization and signature vectors](test-vectors.json)
- [Compact invitation, relay cipher and ML-DSA interoperability vectors](crypto-agility-vectors.json)
- [Projection and conflict vectors](projection-vectors.json)

Under security policy 1, new expense and payment amounts are limited to 1,000,000,000 minor units per operation. Split totals use integer arithmetic. A payment dispute removes the disputed payment’s effect from balances while preserving the original signed record.
