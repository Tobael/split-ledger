# Architecture

An expense starts at the shared React interface. The core validates and signs the operation, persists it on the device, derives the updated balances, and publishes ciphertext when connectivity is available. The following layers implement that lifecycle.

## System context

The same web client runs in a browser tab or as an installed standalone PWA.

```mermaid
flowchart LR
    Messenger[Messenger or shared link] --> Link[HTTPS invite]
    Link --> Web[Browser client]
    Link -->|copy and paste| PWA[Installed PWA]
    PWA --> Core[Shared TypeScript core]
    Web --> Core
    Core --> Relay[Selected self-hosted relay]
    Relay --> Cipher[(Encrypted operations)]
    Core --> Service[v3 group service]
    Service --> WebStore[(Context-local IndexedDB)]
```

The HTTPS invite domain serves the join page. Installed web apps may have a separate identity store from the browser. The service worker precaches the app shell and production assets, allowing offline startup with retained data. The selected relay can be independently operated.

## Client layers

| Layer | Responsibility |
|---|---|
| React UI | Groups, participants, expenses, balances, settings, and join flows |
| Application services | Commands, projections, authorization decisions, and sync orchestration |
| Protocol | Versioned schemas, canonical encoding, signatures, operation IDs, and validation |
| Platform adapters | Identity storage, ledger storage, link reception, sharing, and lifecycle |
| Transport | WebSocket relay protocol and reconnect behavior |

```mermaid
flowchart TD
    UI[Shared React UI] --> App[Application services]
    App --> Protocol[Protocol v3]
    App --> Storage[Storage interfaces]
    App --> Transport[Transport interface]
    UI --> Shell[Static service worker cache]
    Storage --> IndexedDB[Web IndexedDB]
    Transport --> WebSocket[Relay WebSocket]
```

## Trust boundaries

- Clients trust locally verified signatures and deterministic authorization rules.
- Relays are availability helpers, not authorities.
- Invite landing pages are routing helpers, not membership authorities.
- Imported files, deep links, relay envelopes, and persisted records are untrusted until validated.
- IndexedDB stores credentials in the selected web application context. The app requests persistent storage. The service worker cache holds only static application files. A compromised device or deliberate deletion of site data can still expose or destroy local credentials.

## Command lifecycle

```mermaid
sequenceDiagram
    actor User
    participant UI
    participant Core
    participant Store
    participant Relay
    User->>UI: Submit command
    UI->>Core: Validate intent and authorization
    Core->>Core: Build and sign operation
    Core->>Store: Persist locally
    Core-->>UI: Project updated state
    Core->>Relay: Publish encrypted operation
```

Local success does not depend on relay availability. Synchronization retries later. The [data model](02-data-models.md) describes the operation that travels through these layers, and [cryptographic flows](03-crypto-flows.md) describe how the client authenticates it.
