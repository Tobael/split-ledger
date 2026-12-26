# Systemarchitektur

Eine Ausgabe beginnt in der React-Oberfläche. Der Kern prüft und signiert den Vorgang, speichert ihn auf dem Gerät, berechnet die Salden und sendet ihn bei bestehender Verbindung verschlüsselt.

## Gesamtsystem

```mermaid
flowchart LR
    Messenger[Messenger oder geteilter Link] --> Link[HTTPS-Einladung]
    Link --> Web[Browser]
    Link -->|Einfügen| PWA[Installierte PWA]
    PWA --> Core[TypeScript-Kern]
    Web --> Core
    Core --> Relay[Gewähltes Relay]
    Relay --> Cipher[(Verschlüsselte Vorgänge)]
    Core --> Service[Gruppendienst v3]
    Service --> WebStore[(Lokale IndexedDB)]
```

Die Einladungsdomain liefert die Beitrittsseite. Browser und installierte App können getrennte Identitätsspeicher haben. Der Service Worker hält die statischen Dateien für den Start ohne Netz bereit. Das Relay lässt sich unabhängig betreiben.

## Schichten des Clients

| Schicht | Aufgabe |
|---|---|
| React | Gruppen, Teilnehmer, Ausgaben, Salden, Einstellungen und Beitritt |
| Anwendungsdienste | Befehle, Zustandsberechnung, Berechtigungen und Koordination des Abgleichs |
| Protokoll | Versionierte Schemata, kanonische Kodierung, Signaturen, IDs und Prüfung |
| Plattformadapter | Speicherung von Identität und Verlauf, Links, Teilen und Lebenszyklus |
| Transport | WebSocket-Protokoll und Wiederverbindung |

```mermaid
flowchart TD
    UI[React] --> App[Anwendungsdienste]
    App --> Protocol[Protokoll v3]
    App --> Storage[Speicherschnittstelle]
    App --> Transport[Transportschnittstelle]
    UI --> Shell[Statischer Cache]
    Storage --> IndexedDB
    Transport --> WebSocket[WebSocket zum Relay]
```

## Vertrauensgrenzen

- Clients vertrauen lokal geprüften Signaturen und eindeutigen Berechtigungsregeln.
- Relays vermitteln Daten, Einladungsseiten leiten weiter. Über Mitgliedschaft entscheiden die Clients.
- Dateien, Links, Relay-Nachrichten und gespeicherte Daten müssen vor Verwendung geprüft werden.
- Zugangsdaten liegen in der IndexedDB des jeweiligen Kontexts. Die App beantragt dauerhaften Speicher. Der Service Worker speichert nur statische Dateien. Ein kompromittiertes Gerät kann Zugangsdaten offenlegen. Das Löschen von Websitedaten kann sie vernichten.

## Ablauf eines Befehls

```mermaid
sequenceDiagram
    actor Person
    participant UI
    participant Kern
    participant Speicher
    participant Relay
    Person->>UI: Aktion ausführen
    UI->>Kern: Eingabe und Rechte prüfen
    Kern->>Kern: Vorgang erstellen und signieren
    Kern->>Speicher: Lokal sichern
    Kern-->>UI: Neuen Zustand anzeigen
    Kern->>Relay: Verschlüsselt senden
```

Der lokale Erfolg bleibt bei einem Relay-Ausfall bestehen. Die App wiederholt den Abgleich später. Das [Datenmodell](02-data-models.md) beschreibt den Vorgang, die [Kryptografie](03-crypto-flows.md) dessen Authentifizierung.
