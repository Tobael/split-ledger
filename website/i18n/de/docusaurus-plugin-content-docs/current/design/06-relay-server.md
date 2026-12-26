# Das Relay

Wenn Mitglieder zu unterschiedlichen Zeiten online sind, hält das Relay verschlüsselte Vorgänge für sie bereit und meldet neue Einträge in Echtzeit. Die Clients behalten den dauerhaften Verlauf und prüfen die Berechtigungen lokal.

## Aufgaben

- Verschlüsselte Nachrichten speichern und für einen undurchsichtigen Gruppenbereich seitenweise ausliefern.
- Abonnenten über neue Nachrichten informieren.
- Für ausdrücklich einmalige Geräteübergaben Daten in einem Schritt abrufen und löschen.
- Nachrichtengröße, Gruppenspeicher, Verbindungen pro IP, Leerlauf, Seitengröße und optional Aufbewahrungszeit begrenzen.
- Zustandsprüfung, optional geschützte Nutzungsstatistiken und Sperren sowie dokumentierte Datensicherung und Aktualisierung ermöglichen.

Das Relay liest keine Gruppeninhalte, hält keine privaten Identitäts- oder Gruppenschlüssel und entscheidet weder über Mitgliedschaft und Einladungen noch über Salden oder Gültigkeit. Es darf nie die einzige dauerhafte Kopie sein.

```mermaid
flowchart LR
    A[Client A] -->|Verschlüsselt senden| Relay[Relay-API]
    B[Client B] -->|Seiten abrufen| Relay
    Relay --> DB[(Verschlüsselte Daten)]
    Relay --> Limits[Kontingente und Ratenlimits]
    Relay --> Notify[WebSocket-Meldung]
    Notify --> B
```

## Gespeicherte Nachrichten

Gespeichert werden Gruppenbereich, Vorgangs-ID, verschlüsselte Bytes, Eingangszeit und ein ganzzahliger Cursor. Clients wählen und authentifizieren die Verschlüsselung. Das Relay behandelt auch die Version als undurchsichtige Bytes. Für Duplikate zählt das Paar `(group_id, operation_id)`. Das Relay speichert weder Lamport-Zähler noch öffentliche Absenderschlüssel.

## Zugang

Jede WebSocket-Nachricht zum Lesen, Schreiben oder Abonnieren braucht eine zufällige, mit Base64url kodierte Zugangsberechtigung von 32 Byte. Die erste gültige Verwendung bindet die Gruppen-UUID an `SHA-256(capability)`. Andere Berechtigungen scheitern danach. Auch der erste Lesezugriff darf den Bereich anlegen, weil Clients vor dem erneuten Senden lesen und ein leeres Ersatz-Relay auch Mitglieder mit fehlendem Verlauf aufnehmen muss. Die Ausgabe erfolgt in begrenzten Seiten nach Cursor.

Die Registrierung belegt keine Herkunft aus Fair Money. Beliebige Clients können Bereiche erfinden und fremde verschlüsselte Inhalte ablegen. Das Relay begrenzt daher WebSocket-Frames, Vorgänge, Bytes pro Gruppe und insgesamt, Bereiche, Vorgangszahl, Verbindungen, Leerlauf sowie neue Bereiche und Uploads pro IP. Neue Bereiche erfordern einen an UUID und Berechtigung gebundenen Arbeitsnachweis. Das erhöht die Kosten anonymer Nutzung, verhindert aber keine verteilten Angriffe.

Einmalbereiche benötigen eine ausdrückliche Einmalveröffentlichung. Ein berechtigter Abruf liest und löscht den Inhalt atomar. Eine Wiederholung scheitert. Für normale Gruppen ist diese Löschfunktion gesperrt.

Das Relay öffnet `relay-v3.db` und verwendet den WebSocket-Pfad `/ws/v3`.

## Betrieb

Die Referenz nutzt eine Einzelinstanz mit Node.js, Hono, WebSockets und SQLite. Spätere horizontale Skalierung muss dasselbe Protokoll erhalten. Container und Compose sollen ohne zentrale Projektinfrastruktur funktionieren.

Die [Betriebsanleitung](../relay-self-hosting.md) behandelt Einrichtung, Sicherung, Wiederherstellung, Aufbewahrung, Reverse Proxy und Updates. Automatische Löschung ist standardmäßig aus. Ein Mitglied mit genügend lokalem Verlauf kann ein leeres Relay erneut befüllen.

Bei aktivierter Verwaltung sehen Betreiber Bereichskennungen, Bytes, Vorgangszahlen und erste und letzte Eingangszeit. Sie können einen Bereich löschen und sperren, ohne die verschlüsselten Inhalte über die Verwaltungs-API abzurufen. Die Gruppe bleibt lokal nutzbar.
