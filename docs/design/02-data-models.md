# Protocol-v3 data models

Consider the trip expense from the [user guide](../flows/03-adding-expense.md). The payer and other participants have stable IDs, the amount uses integer minor units, and the expense becomes a signed operation. These models let independently stored histories converge while preserving the relationships between participants, expenses, and corrections. The normative schema and interoperability fixtures are in the [protocol specification](../protocol/v3/README.md).

Protocol-v3 persistence stores only validated signed operations. `GroupServiceV3` validates a complete local/remote operation union before persistence and derives `GroupStateV3` on demand; projected group state is not an authoritative stored record.

```ts
type GroupId = string;
type OperationId = string;
type ParticipantId = string;
type CapabilityId = string;
type PublicKey = string;
type Signature = string;

interface SignedOperation<T extends OperationPayload> {
  protocolVersion: 3;
  signatureSuite: 'ml-dsa-65';
  operationId: OperationId;
  groupId: GroupId;
  parents: OperationId[];
  lamportClock: number;
  createdAt: number;
  actorPublicKey: PublicKey;
  payload: T;
  signature: Signature;
}
```

`operationId` is the hash of canonical unsigned content. `parents` describe the known frontier and allow concurrent branches.

## Participants

```ts
interface ParticipantSlot {
  participantId: ParticipantId;
  displayName: string;
  status: 'unclaimed' | 'claimed' | 'disabled';
  claimedRootPublicKey?: PublicKey;
}
```

Balances and expenses reference `ParticipantId`, never identity keys.

## Claim capabilities

```ts
interface ClaimCapability {
  capabilityId: CapabilityId;
  scope: 'targeted' | 'any-unclaimed-slot-reusable';
  participantId?: ParticipantId;
  displayExpiresAt?: number;
  secretCommitment: string;
  proofPublicKey: string;
    status: 'active' | 'consumed' | 'revoked';
}
```

Targeted and reusable open invitations carry an independent signing seed in the encrypted link. The signed issue commits to that seed and includes its ML-DSA-65 public key. Each claimant signs a proof bound to the exact issue, group, slot and root identity. A valid claim grants membership immediately. Reusable capabilities remain active until revocation or signed key rotation. `displayExpiresAt` is advisory.

## Expenses

```ts
interface ExpenseData {
  description: string;
  amountMinorUnits: number;
  currency: string;
  paidBy: ParticipantId;
  splits: Record<ParticipantId, number>;
  category?: string;
  expenseDate?: string;
  importedPayment?: true;
}
```

Amounts are positive safe integers in minor units. Splits are non-negative and sum exactly to the amount.

## Operations

| Operation | Purpose |
|---|---|
| `GroupCreated` | Establish group metadata and creator slot |
| `ParticipantSlotCreated` | Add an unclaimed participant |
| `ParticipantSlotRenamed` | Change participant display name |
| `ClaimCapabilityIssued` | Issue a targeted or open invitation with its signed usage rules |
| `ClaimCapabilityRevoked` | Revoke an active capability, including a reusable link after claims |
| `ParticipantSlotClaimed` | Request a slot using a bound proof |
| `ParticipantSlotRestored` | Creator reopens a disabled slot without the previous identity binding |
| `ParticipantSlotReset` | Auditable administrative reassignment |
| `ParticipantSlotDisabled` | Remove future participation without rewriting history |
| `ExpenseCreated` | Add an expense |
| `ExpenseCorrected` | Replace effective expense data |
| `ExpenseVoided` | Tombstone an expense |
| `SettlementVoided` | Active device of the original payer voids its own payment record |
| `SettlementCreated` | Record a settlement transfer |
| `DeviceAuthorized` | Add a device key for an identity |
| `DeviceRevoked` | Revoke a device key |
| `HistoryMerged` | Meet the 32-parent bound without changing domain state |
| `SettlementDisputed` | Recipient disputes a payment |
| `GroupKeyDistribution` | Individually wrapped new group/relay key material |
| `GroupKeyRotated` | Signed epoch and namespace transition |

## Derived state

Group state is a projection and is never synchronized as authority. Cached projections may be discarded and rebuilt from validated operations.

The TypeScript v3 implementation exposes a complete derived state containing group metadata, participant slots, claim capabilities, devices, effective expenses, settlements, per-currency balances, and the current DAG frontier. Resetting a slot invalidates capabilities issued before that reset; revoked device keys cannot be enrolled again. The [cryptographic flows](03-crypto-flows.md) protect the operations that produce this state.
