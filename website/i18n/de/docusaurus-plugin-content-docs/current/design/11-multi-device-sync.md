# Mehrere Geräte nutzen

Du kannst die Reise auf dem Smartphone beginnen und mit derselben Identität im Browser eines anderen Geräts fortsetzen. Dein Teilnehmerplatz und deine Salden bleiben erhalten.

## Identität und Gruppen übertragen

1. Öffne auf dem Gerät mit deinen Gruppen **Einstellungen** und wähle **Alle Daten exportieren (JSON)**.
2. Vergib ein Passwort. Speichere die verschlüsselte Datei und übertrage sie sicher auf das andere Gerät.
3. Wähle dort beim Einrichten den Import oder unter **Einstellungen** die Option **Identität und Gruppen importieren**. Wähle die Datei und gib das Passwort ein.
4. Öffne deine Gruppen. Das neue Gerät erhält einen eigenen Schlüssel und kann den Verlauf sofort offline verwenden. Änderungen und neue Gruppen werden abgeglichen, sobald die Relays für das Verzeichnis und die Gruppen erreichbar sind.

**Der Import ersetzt die Identität und alle lokalen Gruppen im Zielprofil.** Bewahre Datei und Passwort so auf, dass du auch bei Geräteverlust darauf zugreifen kannst. Die [Anleitung zur Identitätssicherung](../identity-backup.md) erklärt das aktuelle Dateiformat.

## Identität und Geräte

Eine Stammidentität kann mehrere Geräteschlüssel zulassen. Der Platz gehört der Stammidentität. Autorisierte Geräte signieren gewöhnliche Vorgänge.

```mermaid
flowchart TD
    Root[Stammidentität] --> Phone[Smartphone]
    Root --> Browser[Browser]
    Root --> Desktop[Desktop]
    Phone --> Group[Belegter Teilnehmerplatz]
    Browser --> Group
    Desktop --> Group
```

## Dateiübertragung heute

Die passwortgeschützte Sicherung enthält die Stammidentität, das private Verzeichnis, Zugänge und Schlüssel der Gruppen sowie den vollständigen lokal vorhandenen signierten Verlauf. Die App prüft Schlüsselpaar, Gerätezuordnung, Signaturen, Berechtigungen, Gruppen-IDs, Teilnehmerplätze, Verzeichniseinträge und Zugangsformate vor dem Ersetzen. Eine einzige IndexedDB-Transaktion übernimmt alle Daten.

Die Stammidentität autorisiert lokal einen neuen Geräteschlüssel. Beide Sitzungen bleiben nutzbar und gleichen später auch Gerätefreigaben und Widerrufe ab. Gruppen mit Zugang und fehlendem Verlauf bleiben für weitere Abrufversuche erfasst. Fehlen Verlauf oder Zugang einer eigenen Gruppe, schlägt der Export fehl. Bloße Einladungsvorschauen gehören nicht zur Sicherung.

### Grenzen

- Die Datei enthält eine Momentaufnahme. Für spätere Änderungen und neue Gruppen brauchst du Netzwerkzugriff. Bei Lücken muss ein Mitglied mit den fehlenden Daten online kommen.
- Erstelle vor dem Import eine aktuelle Sicherung auf dem Zielgerät.
- Der Export kopiert den privaten Stammschlüssel. Ein Gerätewiderruf löscht weder vorhandene Kopien noch heruntergeladene Daten. Wer den Stammschlüssel besitzt, kann weitere Geräte autorisieren. Eine isolierte Geräteaufnahme ist geplant.

## Automatische Erkennung und Geräteverzeichnis

Jede Identität erhält einen zufälligen, zugangsgeschützten Bereich auf dem beim Erstellen gewählten Relay und ein eigenes Verschlüsselungsgeheimnis. Die Zugangsdaten liegen bei der Identität und in der Sicherung. Das Verzeichnis erscheint nicht als Gruppe. Eine neue Relay-Voreinstellung gilt für neue Gruppen. Angemeldete Geräte nutzen ihr gemeinsames Verzeichnis weiter.

Die Stammidentität signiert jeden Eintrag in einem eigenen Signaturkontext. Einträge können nur angefügt werden.

| Eintrag | Inhalt |
|---|---|
| `GroupShared` | Zugang, Schlüsselmaterial und angezeigter Gruppenname für einen eigenen Platz |
| `DeviceRegistered` | Öffentlicher Geräteschlüssel und Anzeigename |
| `DeviceRevoked` | Dauerhafter Widerruf dieses Geräteschlüssels für die ganze Identität |

Die App verschlüsselt Einträge vor dem Versand. Die ID ist ein Hash über die kanonischen signierten Daten und bindet Identität und Verzeichnis. Beim Einlesen prüft die App Stammsignatur, Hash, Bereich, Schema und widersprüchliche Zugänge. Duplikate bleiben folgenlos. Ein Widerruf hat unabhängig von der Reihenfolge Vorrang. Das Relay erhält weder Mitgliederlisten im Klartext noch Schlüssel.

Beim Start, nach Wiederverbindung, im Vordergrund und regelmäßig führt die App diese Schritte aus.

1. Gerät registrieren und eigene lokale Gruppen bekannt geben.
2. Verzeichniseinträge abrufen, prüfen, zusammenführen und erneut senden.
3. Neue Gruppenzugänge speichern, sofern das Gerät nicht widerrufen oder die Gruppe lokal gelöscht wurde.
4. Gruppen unabhängig abgleichen, Verläufe prüfen und ein neues Gerät nur bei aktivem eigenen Platz und gültigem Geräteschlüssel zulassen.
5. Übergreifende Widerrufe als signierte Gruppenwiderrufe eintragen, auch in erst später entdeckten Gruppen.
6. Gruppen und Geräte aus dem Speicher neu anzeigen. Gruppen mit fehlendem Verlauf erscheinen mit Namen.

Lokale Änderungen stoßen ebenfalls einen Abgleich an. Läuft schon einer, folgt eine weitere Runde. Ein ausgefallenes Verzeichnis blockiert bekannte Gruppen nicht. Nach erfolgreichem Abgleich erscheinen neue Gruppen ohne erneuten Dateitransfer.

Lokales Löschen setzt auf diesem Gerät eine Sperre gegen erneutes Einlesen aus dem Verzeichnis. Andere Geräte behalten die Gruppe. Ein neuer Import hebt lokale Sperren auf.

## Abgleich und Lebenszyklus

Nach dem Abruf und Zusammenführen sendet die App alle lokalen Vorgänge erneut und liest zur Kontrolle nochmals. Fehlende Vorgänger verhindern den Versand nicht. Dadurch kann ein Mitglied ein geleertes Relay wieder befüllen. Die Kontrollabfrage erkennt verlorene Schreibvorgänge. Ein böswilliges Relay kann verschlüsselte Daten verzögern, weglassen, wiederholen oder umsortieren, aber keine gültigen Vorgänge fälschen.

Verbindungsaufbau und Anfragen haben Zeitlimits. Beim Abbruch scheitern offene Aufträge und weitere Schreibversuche. Jede Ergebnisseite muss vorankommen. Import sowie das Löschen von Identität oder Gruppe warten auf laufende Abgleiche, damit verspätete Antworten gelöschte Daten nicht zurückbringen.

## Geplante Geräteaufnahme

```mermaid
sequenceDiagram
    participant Neu as Neues Gerät
    participant Bestehend as Bestehendes Gerät
    participant Relay
    Neu->>Neu: Geräteschlüssel erzeugen
    Neu-->>Bestehend: Kurzlebige Anfrage zeigen
    Bestehend->>Bestehend: Schlüssel prüfen und zulassen
    Bestehend->>Relay: Freigabe verschlüsselt senden
    Neu->>Relay: Freigabe abrufen und prüfen
```

Die kurzlebige Berechtigung gilt einmal für eine Identität und ist von Gruppeneinladungen getrennt.

## Widerruf

Ein Widerruf verhindert nach den kausalen Regeln künftige Vorgänge des Geräts. Für Verwaltung und Widerruf verwendet die App den aktuellen Geräteschlüssel. Die Hintergrundsynchronisation lässt widerrufene Schlüssel nie automatisch wieder zu. Die Entscheidung bleibt lokal im Verzeichnis und wird bei der nächsten Verbindung weitergegeben. Sobald die App den Widerruf kennt, blockiert sie normale Aktionen, Gruppenerkennung und Aufnahme auf diesem Gerät. Frühere gültige Vorgänge bleiben bestehen. Offline-Geräte erfahren erst beim Abgleich vom Widerruf.

## Speicher je Plattform

Browser und installierte PWAs verwalten ihre lokalen Schlüssel im jeweiligen Speicherkontext. Die App beantragt dauerhaften Speicher. Das Löschen von Websitedaten kann Schlüssel entfernen. Gerätenamen und letzte Aktivität dienen nur der Orientierung. Ein gleicher Name verleiht keine Berechtigung.
