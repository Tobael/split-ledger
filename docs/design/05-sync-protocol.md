# Synchronization protocol

Two trip participants may record different expenses while offline. Synchronization exchanges their encrypted, content-addressed operations, validates both histories, and converges by set union. Each device derives the same balances once it has the same valid operations.

## Lifecycle

```mermaid
sequenceDiagram
    participant Client
    participant Relay
    Client->>Relay: Authenticate opaque group capability
    Client->>Relay: Fetch paginated operation IDs
    Relay-->>Client: Return operation inventory
    Client->>Relay: Request missing ciphertext IDs
    Relay-->>Client: Return encrypted envelopes
    Client->>Client: Decrypt, schema-check, and validate
    Client->>Relay: Publish locally retained IDs missing from inventory
    Client->>Relay: Fetch inventory to verify publication
    Client->>Client: Merge validated set and refresh projection
```

## Requirements

- Publication is idempotent by authenticated operation ID.
- Fetching is paginated and bounded.
- Concurrent admission challenges for the initial subscription and fetch share one proof and retry the pending request once, so duplicate responses cannot satisfy a later read barrier.
- Clients page through available IDs and fetch missing envelopes. Independent valid operations are accepted when their parents are present; incomplete branches are retried.
- Invalid ciphertext or operations are quarantined or rejected locally.
- Local commands remain available while disconnected.
- The web client retries on startup, periodic lifecycle ticks, connectivity recovery and return to the foreground. Network operations have bounded deadlines.
- Relay errors never cause accepted local operations to be deleted.
- Every reconnect performs anti-entropy in both directions: compare relay and retained IDs and publish missing local operations. An empty inventory causes republication of the complete retained set.
- A fresh or replaced relay can be rebuilt from any online member whose local history contains the required operations.
- A group remains locally usable with no relay. A relay is needed only when devices need an asynchronous rendezvous point for synchronization.
- When validation is blocked by unavailable ancestors or an empty relay, the client shows that another member with the missing history must come online.

Independent operations are validated together in causal order and committed in one storage transaction. Invalid parents exclude only dependent branches. The relay client publishes at most 32 encrypted records at once, verifies retention by ID, and retries records missing after temporary rate limits.

## Convergence

If two honest clients eventually receive the same valid operation set and use the same protocol version, their derived state must match. Property tests must cover arbitrary delivery order, duplication, delay, and concurrent branches.

Relay persistence improves asynchronous availability but is not a correctness dependency. Operation IDs make complete-set republication safe and idempotent. Clients may optimize exchange with cursors, frontiers, or set reconciliation, but an optimization must not eliminate the ability to seed an empty relay from durable local state.

## Group secrets

Possession of a decryption key is not automatically equivalent to operation authority. Encryption controls confidentiality; signatures and projected permissions control writes. After removal, the coordinator commits a new group-key epoch and changes the opaque relay namespace. Prior access is kept locally to republish transition records and their historical causal frontier. Operations that descend from a committed transition are never republished under its predecessor key. Members with a current key republish the signed history under the new namespace, preserving operation IDs. A member that has not seen the transition needs an eligible member with the relevant archived access to come online.

## Version negotiation

Encrypted operations include the protocol version and an authenticated signing-suite field for ML-DSA. Group access pins an authenticated relay envelope version. Clients reject unsupported formats and invalid operations. See [the protocol specification](../protocol/v3/README.md) for wire details.
