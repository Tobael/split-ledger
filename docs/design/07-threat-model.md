# Threat model

The preceding architecture protects group data and authenticates operations locally. Its security boundaries depend on the keys held by participants, the integrity of their devices, and the ability to exchange encrypted history. A malicious relay can delay, omit, replay, or reorder ciphertext even when it cannot forge valid operations.

## Protected assets

- Expense descriptions, amounts, participants, and history.
- Identity and device private keys.
- Group encryption material and invite capability secrets.
- Integrity and deterministic interpretation of accepted operations.
- Availability sufficient for practical synchronization.

## Adversaries

| Adversary | Capabilities |
|---|---|
| Malicious relay | Observe metadata; delay, omit, replay, reorder, or delete ciphertext |
| Network attacker | Observe or alter traffic not protected by transport and message crypto |
| Malicious participant | Create authorized operations, share secrets, and attempt conflicts |
| Invite thief | Use a stolen invite to request an eligible slot before single-use consumption or observed revocation |
| Compromised device | Read locally accessible secrets and act as that device |
| Resource attacker | Flood connections, groups, or oversized envelopes |
| Opaque-content abuser | Store unrelated encrypted or encoded material that the relay cannot classify |

## Security guarantees

- Relay ciphertext does not reveal valid group plaintext without the group key.
- Invalid signatures and unauthorized operations are rejected locally.
- Accepted history is tamper-evident.
- Targeted claim capabilities cannot claim a different slot or group.
- Honest clients with the same valid operation set converge.

## Explicit limitations

- A relay can censor or delete its ciphertext copy. Availability returns only when a member retaining the missing operations republishes them through an honest reachable relay.
- Traffic metadata can reveal timing, size, relay, and group activity patterns.
- A stolen, unlocked device can act with its available keys until revocation is observed.
- Historical ciphertext remains readable to holders of its epoch key. After participant removal, the coordinator rotates group and relay credentials once the remaining members have key-agreement credentials. Offline devices must observe the transition before publishing under the new key.
- All protocol v3 identities and devices use ML-DSA-65. Identity-wide key retirement and stable root credential rotation remain design work.
- Bearer invite secrets can be stolen before use. Anyone holding the full link can claim an eligible slot before the link is revoked or consumed.
- The browser cannot guarantee storage isolation equivalent to an OS secure store.
- No production-security claim should be made before external review.
- A syntactically valid new namespace and ciphertext envelope are not proof that the data was produced by Fair Money. A public relay cannot content-scan end-to-end encrypted payloads and must assume arbitrary opaque uploads.

## Mitigations

Use TLS, encrypted payloads, scoped capabilities, strict schemas, quotas, local durable storage, reconnect anti-entropy, explicit missing-member UX, device revocation, single-use targeted invitations, revocable reusable open group links with bound signature proofs, minimal logs, dependency review, and adversarial/property testing.

Storage ceilings can themselves be exhausted by abusive clients. The relay combines per-source namespace/upload limits with proof-of-work admission for unknown namespaces, while authenticated operators can inspect opaque usage metadata and block namespaces without inspecting their contents. These controls raise cost and bound damage; they do not stop distributed resource attacks, so edge limits and disk alerts remain necessary.
