# Library decisions

Dependencies are implementation tools, not protocol definitions. Signed bytes and validation behavior must be specified independently and covered by test vectors.

## Current baseline

| Area | Choice | Reason |
|---|---|---|
| Shared UI | React, React Router, Vite, shadcn/ui, Tailwind CSS | Reusable accessible primitives and one responsive frontend for browser and installed PWA |
| Language | TypeScript | Shared browser, core, and relay implementation |
| Validation | Zod | Strict runtime validation at trust boundaries |
| Cryptography | Noble packages and Web Crypto | ML-DSA-65 signatures, ML-KEM-768 key agreement, AES-GCM and platform randomness |
| Invitation encoding | cborg | Deterministic CBOR with native byte strings |
| Tests | Vitest and fast-check | Unit, integration, and property testing |
| Relay HTTP | Hono | Small cross-runtime HTTP layer |
| Relay realtime | `ws` | WebSocket transport |
| Relay database | `better-sqlite3` | Simple self-hosted single-instance persistence |
| Documentation | Docusaurus and Mermaid | Versioned Markdown source with local search and diagrams |

## Target additions

| Area | Preferred choice | Notes |
|---|---|---|
| Installation and offline launch | Web app manifest, Service Worker, Cache API | Precache only production application files using a build-versioned cache |
| Storage persistence | StorageManager | Request and report durable origin storage using the platform adapter |
| Web operation set | IndexedDB through `OperationStorageV3` | Dedicated protocol v3 database; projection state is derived rather than authoritative |
| Browser E2E | Playwright | Web join, persistence, offline, and sync flows |

## Selection rules

- Prefer maintained packages supporting the project's declared Node and browser versions.
- Pin native dependencies deliberately and allow required install scripts explicitly.
- libp2p, WebRTC, and the composite transport were deleted. Do not reintroduce them until a measured requirement justifies the complexity.
- Do not move protocol correctness into an ORM, UI framework, or platform plugin.
- Review licenses and security posture before adoption.
- Keep shared shadcn/ui components in `packages/web/src/components/ui`.
