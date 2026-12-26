---
title: Changelog
description: Development milestones reconstructed from the Fair Money Git history.
---

# Changelog

## December 26, 2026 — v1.1.0 candidate

Both invitation types now allow direct entry. This candidate uses authenticated invitation formats 9 and 10 and requires fresh test groups. CI now runs for every branch push. The homelab hosts branch previews with their own web app, relay and documentation. A merge removes the preview.

## December 23, 2026 — Protocol v3 candidate

Target cutover is January 1, 2027. The candidate establishes ML-DSA-65 signing, independent ML-KEM-768 device credentials, mandatory possession proofs and direct membership through invitations, authenticated relay envelopes, confirmed inventory synchronization and encrypted identity snapshots. Implementation and release status are tracked in [issue #1](https://github.com/Tobael/fair-money/issues/1) and [draft PR #2](https://github.com/Tobael/fair-money/pull/2). See the [candidate verification record](manual-web-test-results.md).

The web app now validates data without dynamic JavaScript compilation. The web container removes the invalid IPv6 WebSocket source from its content security policy.

## Development milestones

Tags through v0.8.0 mark retrospective milestones on main. Dates refer to the original commits. Detailed historical change notes and review records are available in the [archived documentation in Git](https://github.com/Tobael/fair-money/blob/0c9412e759bb0e99ad3ba8eeea989de13263ee1f/docs/changelog.md).

| Tag | Date | Commit | Milestone |
| --- | --- | --- | --- |
| [v0.1.0](https://github.com/Tobael/fair-money/tree/v0.1.0) | 2026-02-13 | [1de6622](https://github.com/Tobael/fair-money/commit/1de6622) | Initial expense tracking |
| [v0.2.0](https://github.com/Tobael/fair-money/tree/v0.2.0) | 2026-02-21 | [80652ad](https://github.com/Tobael/fair-money/commit/80652ad) | Identity transfer and synchronization |
| [v0.3.0](https://github.com/Tobael/fair-money/tree/v0.3.0) | 2026-03-09 | [16a167f](https://github.com/Tobael/fair-money/commit/16a167f) | Settlement tracking |
| — | 2026-07-15 | [ed0c96e](https://github.com/Tobael/fair-money/commit/ed0c96e) | Concurrent signed operation graph |
| [v0.4.0](https://github.com/Tobael/fair-money/tree/v0.4.0) | 2026-07-17 | [1fc6107](https://github.com/Tobael/fair-money/commit/1fc6107) | Signed operation graph and responsive web app |
| [v0.5.0](https://github.com/Tobael/fair-money/tree/v0.5.0) | 2026-07-19 | [defe041](https://github.com/Tobael/fair-money/commit/defe041) | Relay quotas and admission controls |
| — | 2026-11-10 | [9ff3745](https://github.com/Tobael/fair-money/commit/9ff3745) | Deployment connectivity repair |
| [v0.6.0](https://github.com/Tobael/fair-money/tree/v0.6.0) | 2026-11-25 | [a9b9e2a](https://github.com/Tobael/fair-money/commit/a9b9e2a) | Multiple devices and history recovery |
| [v0.7.0](https://github.com/Tobael/fair-money/tree/v0.7.0) | 2026-12-19 | [d3cba15](https://github.com/Tobael/fair-money/commit/d3cba15) | Installable PWA and reusable invitations |
| [v0.8.0](https://github.com/Tobael/fair-money/tree/v0.8.0) | 2026-12-21 | [df93a51](https://github.com/Tobael/fair-money/commit/df93a51) | Mobile onboarding and messenger links |
| [v0.9.0](https://github.com/Tobael/fair-money/tree/v0.9.0) | 2026-12-21 | [3a59cae](https://github.com/Tobael/fair-money/commit/3a59cae2ca7c472e902527da3d05042a089a8032) | Settlement optimization and bilingual documentation |
| [v1.0.0-rc.1](https://github.com/Tobael/fair-money/tree/v1.0.0-rc.1) | 2026-12-21 | [a909082](https://github.com/Tobael/fair-money/commit/a909082400b7c4b0f116b905d45805f5955e23ba) | Expense splits, imports, settlements and archive |
| [v1.0.0-rc.2](https://github.com/Tobael/fair-money/tree/v1.0.0-rc.2) | 2026-12-21 | [2b06f3c](https://github.com/Tobael/fair-money/commit/2b06f3ccc063374b8a24a984d1fa21115f3bee16) | Automatic app updates |
| [v1.0.0](https://github.com/Tobael/fair-money/tree/v1.0.0) | 2026-12-21 | [f76262a](https://github.com/Tobael/fair-money/commit/f76262a39ff834568520cae3ac3bfa6a941311e4) | Device testing and release |
| [v1.0.1](https://github.com/Tobael/fair-money/tree/v1.0.1) | 2026-12-21 | [69e89f3](https://github.com/Tobael/fair-money/commit/69e89f38866ff01ee63be9a4ae6ca5748a0cce3c) | Fair Money branding and homepage |
| [v1.0.2](https://github.com/Tobael/fair-money/tree/v1.0.2) | 2026-12-21 | [cca99e7](https://github.com/Tobael/fair-money/commit/cca99e7cde353ea8999765835b8f926bcb4bb8f1) | Shared icon and local fonts |
| [v1.0.3](https://github.com/Tobael/fair-money/tree/v1.0.3) | 2026-12-21 | [bf2b4d8](https://github.com/Tobael/fair-money/commit/bf2b4d8206ae8540aeac6fe83a76f58fa0ff3649) | Icon cache refresh |
| [v1.0.4](https://github.com/Tobael/fair-money/tree/v1.0.4) | 2026-12-22 | [07909a5](https://github.com/Tobael/fair-money/commit/07909a5b43218362588abe7a0685de273203e030) | Security hardening and group key rotation |
| [v1.0.5](https://github.com/Tobael/fair-money/tree/v1.0.5) | 2026-12-22 | [d148ed3](https://github.com/Tobael/fair-money/commit/d148ed3b3bc27ced5b90ee4294ebdad67127f031) | Synchronization and settlement hardening |
