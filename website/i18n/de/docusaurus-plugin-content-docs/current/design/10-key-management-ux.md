# Identitäten und Schlüssel bedienen

Im Alltag geht es um Identitäten, Geräte und Plätze. Schlüsselwerte gehören in die erweiterte Diagnose.

## Erster Start

```mermaid
flowchart TD
    Start[Fair Money öffnen] --> Existing{Identität vorhanden?}
    Existing -->|Ja| Dashboard[Übersicht]
    Existing -->|Nein| Name[Anzeigename wählen]
    Name --> Generate[Identität und Gerät anlegen]
    Generate --> Store[Über Adapter speichern]
    Store --> Dashboard
```

Die App speichert Identitäten in IndexedDB und beantragt dauerhaften Speicher. Auf iOS solltest du Fair Money vor dem Anlegen oder Importieren auf dem Home-Bildschirm installieren. App und eingebetteter Browser können getrennte Speicher haben. Die Einstellungen zeigen die Speicherentscheidung und erklären Sicherungen.

## Einladungen

Die Beitrittsseite zeigt den vorgegebenen Namen oder freie Plätze zur Auswahl. Sie verlangt eine Bestätigung und meldet fehlende Schlüssel oder Verläufe getrennt. Hinweise auf Relay-Betreiber und unverbindliche Ablaufzeit sind geplant.

Die mobile Einrichtung empfiehlt die Installation und ermöglicht das Kopieren der vollständigen Einladung. Beim Beitritt siehst du die lokale Identität, kannst den Link kopieren oder eine verschlüsselte Identität importieren. Bestätigung und Übersicht zeigen die Hauptadresse. Nach dem ersten Beitritt genügt das App-Symbol. Die App nutzt den Installationsdialog des Browsers, falls verfügbar, und bietet sonst manuelle Schritte. Bei verbrauchten Links verweist sie auf die ursprüngliche Identität oder einen neuen Link.

## Geräte

Geräte lassen sich prüfen, widerrufen oder per verschlüsselter Sicherung hinzufügen. Die Stammidentität bestätigt die Aufnahme. Ein Widerruf wirkt bei anderen Geräten nach Empfang. Alle Geräte nutzen ML-DSA-65 und ML-KEM-768.

Ein geplanter QR-Code für Geräte darf wegen Größe, Kameras und Bildschirmfotos nie die vollständige Sicherung enthalten. Er soll nur einen einmaligen Verweis und den Schlüssel einer kurzlebigen, Ende-zu-Ende-verschlüsselten Relay-Übergabe enthalten. Bis dahin dient die passwortgeschützte Datei zur Übertragung.

## Verlust der Identität

Unterscheide die Übertragung auf eigene Geräte, den Import einer Sicherung und die Neuzuweisung eines Platzes durch den Gruppenersteller. Die Neuzuweisung bindet eine neue Identität und stellt den alten Schlüssel nicht wieder her. Sie muss nachvollziehbar sein und vor dem Kontrollwechsel warnen. Andere Mitglieder können keine privaten Schlüssel wiederherstellen.

## Umgang mit Geheimnissen

- Im normalen Betrieb keine privaten Schlüssel anzeigen oder in gewöhnliche QR-Einladungen schreiben.
- Vor dem Export eine erneute Authentifizierung verlangen, soweit die Plattform das unterstützt.
- Bildschirmfotos, Zwischenablage, Analysedienste und Protokollierung bei Geheimnissen vermeiden.
