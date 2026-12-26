# Entwurfsgrundsätze

Am Anfang steht eine gemeinsame Ausgabe. Sie muss stimmen, auch wenn manche Personen offline sind oder noch gar nicht beigetreten sind.

## Von den Anforderungen zur Architektur

| Anforderung | Entscheidung |
|---|---|
| Personen vor dem Beitritt hinzufügen | Feste Teilnehmerplätze bestehen unabhängig von kryptografischen Identitäten. |
| Ausgaben nachvollziehbar korrigieren | Signierte Vorgänge bleiben unverändert. Korrekturen und Aufhebungen beziehen sich auf frühere Einträge. |
| Auf mehreren Geräten offline arbeiten | Vorgänge bilden Abhängigkeiten und parallele Änderungen ab. Jeder Client berechnet aus derselben gültigen Menge denselben Zustand. |
| Ausgaben vertraulich halten | Clients verschlüsseln vor dem Versand und prüfen Signaturen und Berechtigungen lokal. |
| Ohne verfügbares Relay weiterarbeiten | Das Relay ist austauschbar und selbst betreibbar. Mitglieder behalten den Verlauf und senden ihn erneut. Fehlen Daten, bittet die App darum, ein Mitglied mit vollständigem Verlauf online zu bringen. |
| Eine Identität auf mehreren Geräten verwenden | Export und Import, Geräteaufnahme und Widerruf ermöglichen den Wechsel. |
| Plattformübergreifend arbeiten | Die vollständige React-App läuft im Browser und als PWA mit gemeinsamen Schnittstellen für Speicher, Links und Lebenszyklus. |

## Lesepfad

Die [Architektur](01-architecture.md) stellt Client und Relay vor. [Datenmodell](02-data-models.md), [Kryptografie](03-crypto-flows.md) und [Prüfung](04-ledger-validation.md) erklären, wie eine Ausgabe Teil des lokalen Verlaufs wird. Anschließend zeigen [Synchronisation](05-sync-protocol.md) und [Relay](06-relay-server.md) den Austausch zwischen Geräten.

Das [Bedrohungsmodell](07-threat-model.md) und die [kryptografische Agilität](15-cryptographic-agility.md) behandeln Annahmen und geplante Verbesserungen. Die genauen Formate stehen in der [Spezifikation](../protocol/v3/README.md).
