---
title: Änderungen
description: Entwicklungsmeilensteine aus dem Git-Verlauf von Fair Money.
---

# Änderungsverlauf

## 26. Dezember 2026 – Kandidat v1.1.0

Beide Einladungsarten ermöglichen den direkten Beitritt. Dieser Kandidat verwendet die authentifizierten Formate 9 und 10 und benötigt neue Testgruppen. Die CI läuft bei jedem Push. Das Homelab stellt pro Branch eine eigene Web-App mit Relay und Dokumentation bereit. Beim Merge wird die Testumgebung entfernt.

## 23. Dezember 2026 – Protokoll-v3-Kandidat

Die Umstellung ist für den 1. Januar 2027 geplant. Der Kandidat führt ML-DSA-65-Signaturen, unabhängige ML-KEM-768-Geräteschlüssel, obligatorische Besitznachweise und direkten Beitritt per Einladung, authentifizierte Relay-Daten, bestätigten Inventarabgleich und verschlüsselte Identitätssicherungen ein. Änderungen und Freigabe stehen in [Issue #1](https://github.com/Tobael/fair-money/issues/1) und [Entwurfs-PR #2](https://github.com/Tobael/fair-money/pull/2). Die [Prüfergebnisse](manual-web-test-results.md) dokumentieren den Kandidatenstand.

Die Web-App validiert Daten jetzt ohne dynamische JavaScript-Kompilierung. Der Webcontainer entfernt die ungültige IPv6-WebSocket-Quelle aus seiner Content Security Policy.

## Entwicklungsmeilensteine

Die Tabelle dokumentiert frühere Entwicklungsstände. Ausführliche historische Änderungshinweise und damalige Prüfberichte finden sich in der [archivierten Dokumentation im Git-Verlauf](https://github.com/Tobael/fair-money/blob/0c9412e759bb0e99ad3ba8eeea989de13263ee1f/website/i18n/de/docusaurus-plugin-content-docs/current/changelog.md).

| Tag | Datum | Commit | Meilenstein |
| --- | --- | --- | --- |
| [v0.1.0](https://github.com/Tobael/fair-money/tree/v0.1.0) | 2026-02-13 | [1de6622](https://github.com/Tobael/fair-money/commit/1de6622) | Erste Ausgaben |
| [v0.2.0](https://github.com/Tobael/fair-money/tree/v0.2.0) | 2026-02-21 | [80652ad](https://github.com/Tobael/fair-money/commit/80652ad) | Identitätsübertragung und Synchronisierung |
| [v0.3.0](https://github.com/Tobael/fair-money/tree/v0.3.0) | 2026-03-09 | [16a167f](https://github.com/Tobael/fair-money/commit/16a167f) | Ausgleichszahlungen |
| — | 2026-07-15 | [ed0c96e](https://github.com/Tobael/fair-money/commit/ed0c96e) | Paralleler signierter Vorgangsgraph |
| [v0.4.0](https://github.com/Tobael/fair-money/tree/v0.4.0) | 2026-07-17 | [1fc6107](https://github.com/Tobael/fair-money/commit/1fc6107) | Signierter Vorgangsgraph und responsive Web-App |
| [v0.5.0](https://github.com/Tobael/fair-money/tree/v0.5.0) | 2026-07-19 | [defe041](https://github.com/Tobael/fair-money/commit/defe041) | Relay-Limits und Zugangskontrolle |
| — | 2026-11-10 | [9ff3745](https://github.com/Tobael/fair-money/commit/9ff3745) | Reparatur der Deployment-Verbindung |
| [v0.6.0](https://github.com/Tobael/fair-money/tree/v0.6.0) | 2026-11-25 | [a9b9e2a](https://github.com/Tobael/fair-money/commit/a9b9e2a) | Mehrere Geräte und Wiederherstellung des Verlaufs |
| [v0.7.0](https://github.com/Tobael/fair-money/tree/v0.7.0) | 2026-12-19 | [d3cba15](https://github.com/Tobael/fair-money/commit/d3cba15) | Installierbare PWA und wiederverwendbare Einladungen |
| [v0.8.0](https://github.com/Tobael/fair-money/tree/v0.8.0) | 2026-12-21 | [df93a51](https://github.com/Tobael/fair-money/commit/df93a51) | Mobiler Einstieg und Messenger-Links |
| [v0.9.0](https://github.com/Tobael/fair-money/tree/v0.9.0) | 2026-12-21 | [3a59cae](https://github.com/Tobael/fair-money/commit/3a59cae2ca7c472e902527da3d05042a089a8032) | Ausgleichsoptimierung und zweisprachige Dokumentation |
| [v1.0.0-rc.1](https://github.com/Tobael/fair-money/tree/v1.0.0-rc.1) | 2026-12-21 | [a909082](https://github.com/Tobael/fair-money/commit/a909082400b7c4b0f116b905d45805f5955e23ba) | Aufteilungen, Importe, Zahlungen und Archiv |
| [v1.0.0-rc.2](https://github.com/Tobael/fair-money/tree/v1.0.0-rc.2) | 2026-12-21 | [2b06f3c](https://github.com/Tobael/fair-money/commit/2b06f3ccc063374b8a24a984d1fa21115f3bee16) | Automatische App-Aktualisierung |
| [v1.0.0](https://github.com/Tobael/fair-money/tree/v1.0.0) | 2026-12-21 | [f76262a](https://github.com/Tobael/fair-money/commit/f76262a39ff834568520cae3ac3bfa6a941311e4) | Gerätetests und Freigabe |
| [v1.0.1](https://github.com/Tobael/fair-money/tree/v1.0.1) | 2026-12-21 | [69e89f3](https://github.com/Tobael/fair-money/commit/69e89f38866ff01ee63be9a4ae6ca5748a0cce3c) | Fair-Money-Marke und Startseite |
| [v1.0.2](https://github.com/Tobael/fair-money/tree/v1.0.2) | 2026-12-21 | [cca99e7](https://github.com/Tobael/fair-money/commit/cca99e7cde353ea8999765835b8f926bcb4bb8f1) | Gemeinsames Symbol und lokale Schriften |
| [v1.0.3](https://github.com/Tobael/fair-money/tree/v1.0.3) | 2026-12-21 | [bf2b4d8](https://github.com/Tobael/fair-money/commit/bf2b4d8206ae8540aeac6fe83a76f58fa0ff3649) | Aktualisierung der Symbol-Caches |
| [v1.0.4](https://github.com/Tobael/fair-money/tree/v1.0.4) | 2026-12-22 | [07909a5](https://github.com/Tobael/fair-money/commit/07909a5b43218362588abe7a0685de273203e030) | Sicherheitsmaßnahmen und Gruppenschlüsselrotation |
| [v1.0.5](https://github.com/Tobael/fair-money/tree/v1.0.5) | 2026-12-22 | [d148ed3](https://github.com/Tobael/fair-money/commit/d148ed3b3bc27ced5b90ee4294ebdad67127f031) | Absicherung des Abgleichs und der Zahlungen |
