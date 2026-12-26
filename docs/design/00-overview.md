# Design principles

The user journey starts with a person paying for a shared expense. Every layer of Fair Money follows from the requirement to record that expense accurately, even when some participants have no network connection or have yet to join.

## From product requirements to architecture

| Requirement | Design decision |
|---|---|
| Add people before they join | Stable participant slots exist independently of cryptographic identities. |
| Correct an expense without losing history | Signed operations are immutable. Corrections and voids reference earlier operations. |
| Make changes on different devices while offline | Operations explicitly represent causal relationships and concurrent changes. Clients deterministically derive state from a valid operation set. |
| Keep expenses private | Clients encrypt data before synchronization and verify signatures and authorization locally. |
| Keep groups usable when a relay is unavailable | Relays are untrusted, independently self-hostable and replaceable. Members retain their history and republish it when connected. Missing-history clients explain that another complete member needs to come online. |
| Use the same identity across devices | Intentional identity export and import, device enrollment and revocation provide portability. The target excludes social recovery ceremonies. |
| Use Fair Money on any platform | The complete React application runs in a browser or installed PWA, with shared storage, link and lifecycle adapters. |

## Reading the architecture

The [system architecture](01-architecture.md) introduces the client and relay. Follow it through the [data model](02-data-models.md), [cryptographic flows](03-crypto-flows.md), and [operation validation](04-ledger-validation.md) to understand how an expense becomes authenticated local history. The [synchronization protocol](05-sync-protocol.md) explains how that history reaches other devices, and the [relay design](06-relay-server.md) explains what happens on the server.

The [threat model](07-threat-model.md) and [cryptographic agility](15-cryptographic-agility.md) describe security assumptions and planned improvements. For exact formats and rules, use the [protocol v3 specification](../protocol/v3/README.md).
