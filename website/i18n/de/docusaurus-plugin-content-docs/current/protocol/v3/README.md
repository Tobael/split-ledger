---
mdx:
  format: mdx
---

import useDocusaurusContext from '@docusaurus/useDocusaurusContext';

# Fair Money – Protokoll v3

Protokoll v3 definiert die signierten Vorgänge, Identitäten, Einladungen und Sicherungen von Fair Money. Die <a href={useDocusaurusContext().siteConfig.url + "/docs/protocol/v3/"}>englische Spezifikation</a> beschreibt die exakten Byteformate und Regeln.

- Signierte Vorgänge verwenden `protocolVersion: 3` und `signatureSuite: "ml-dsa-65"`. Kanonisches JSON nach RFC 8785, SHA-256-Vorgangs-IDs und ML-DSA-65 schützen den vollständigen Inhalt.
- Jeder Geräteschlüssel besitzt einen eigenen ML-KEM-768-Schlüssel für den Austausch von Gruppenschlüsseln. Die Stammidentität signiert die Aufnahme und das Gerät belegt den Besitz seines Signaturschlüssels.
- Einladungen nutzen authentifiziertes CBOR mit Präfix `9.` beziehungsweise `10.` nach einem Schlüsselwechsel. Persönliche und wiederverwendbare offene Links erfordern einen signierten Besitznachweis für den direkten Beitritt.
- AES-256-GCM schützt Relay-Daten und bindet Protokoll, Namespace und Vorgangs-ID. Nach einem Ausschluss verteilt das zuständige Creator-Gerät neue Schlüssel an verbleibende Mitglieder.
- Das Relay verwendet `/ws/v3` und `/api/v3/`. Der lokale IndexedDB-Speicher heißt `fair-money-v3`. Identitätsdateien verwenden die authentifizierte Verschlüsselungs- und Snapshot-Version 4.
- Das Relay kann verschlüsselte Daten verzögern, weglassen, wiederholen oder umordnen. Mitglieder können fehlende Daten aus ihrem lokalen Verlauf erneut veröffentlichen.

## Berechtigungen

Der Gruppenersteller verwaltet Plätze und Einladungen. Ausgaben und Zahlungen erfordern einen autorisierten aktiven Geräteschlüssel. Kausale Widerrufsgrenzen und die deterministische Projektion begrenzen die Wirkung konkurrierender Vorgänge.

## Einladungen und ihre Gültigkeit

Eine Einladungsanfrage bindet die Gruppen-ID, die genaue Ausgabe der Einladung, den gewählten Platz und die Stammidentität. Ein gültiger Nachweis ermöglicht den sofortigen Beitritt. Persönliche Einladungen werden beim Beitritt verbraucht. Wiederverwendbare offene Links bleiben bis zum Widerruf aktiv. Ein zurückgesetzter Platz erfordert eine neue Einladung.

## Dateien

- [JSON-Schema für Vorgänge](../../../../../../../docs/protocol/v3/operation.schema.json)
- [JSON-Schema für Einladungen](../../../../../../../docs/protocol/v3/invite.schema.json)
- [Testvektoren für Signaturen](../../../../../../../docs/protocol/v3/test-vectors.json)
- [Testvektoren für Einladungen, Relay und ML-DSA](../../../../../../../docs/protocol/v3/crypto-agility-vectors.json)
- [Testvektoren für Projektion](../../../../../../../docs/protocol/v3/projection-vectors.json)
