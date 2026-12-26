# Prüfprotokoll des Protokoll-v3-Kandidaten

Kandidat [e3e9dfa](https://github.com/Tobael/fair-money/commit/e3e9dfaa8437bf60780329ff65e48fb153be6dba), erstellt am 23. Dezember 2026. Zieltermin für die Umstellung ist der 1. Januar 2027. Fortschritt in [Issue #1](https://github.com/Tobael/fair-money/issues/1) und [Entwurfs-PR #2](https://github.com/Tobael/fair-money/pull/2).

## Automatische Prüfungen für den Stand vom 23. Dezember

| Prüfung | Ergebnis |
|---|---|
| Kern- und Protokolltests | 97 bestanden |
| Relay-Integrationstests | 40 bestanden |
| Web-Tests | 130 bestanden |
| Lint und Produktionsbuild | Bestanden |
| Englischer und deutscher Dokumentationsbuild | Bestanden |
| Abhängigkeitsprüfungen | Keine gemeldeten Schwachstellen |
| Smoke-Tests der Web- und Relay-Container | Bestanden |
| [GitHub CI](https://github.com/Tobael/fair-money/actions/runs/51284289086) und [Dokumentations-CI](https://github.com/Tobael/fair-money/actions/runs/51284289026) | Bestanden |

## Prüfungen auf echten Geräten

Führe den [manuellen Prüfplan](manual-web-test-plan.md) mit dem bereitgestellten Kandidaten aus. Trage Web- und Relay-Commit, Hardware, Betriebssystem, Browser- oder Messenger-Version, Datum, Ergebnis und bereinigte Nachweise ein. Für diesen Kandidaten sind noch keine Prüfungen auf echten Geräten dokumentiert.

| Bereich | Ergebnis |
|---|---|
| Installierte PWA auf iOS, Safari und Messenger-Links | Offen |
| Installierte PWA auf Android und Messenger-Links | Offen |
| Desktopbrowser und installierte PWA | Offen |
| Identitätsspeicher, Offline-Start und Aktualisierung | Offen |
| Direkter Beitritt mit persönlichen und offenen Links | Offen |
| Korrekturen, Ausgleich und parallele Änderungen | Offen |
| Identitätssicherung, Import und Gerätewiderruf | Offen |
| Relay-Verlust, Gruppenschlüsselwechsel und Verlauf | Offen |

## Freigabe

Externe kryptografische und Protokollprüfung, Datenschutz- und Rechtsprüfung sowie die Betreiberprüfung zu Aufbewahrung und Unterauftragnehmern stehen aus. Die Geräteprüfung und Vorbereitung der Bereitstellung werden in Issue #1 verfolgt. Der Kandidat wartet auf die Freigabe der Umstellung.
