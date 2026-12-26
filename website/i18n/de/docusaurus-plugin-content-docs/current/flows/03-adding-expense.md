# Ausgaben und Ausgleich

Du kannst alle eingetragenen Personen berücksichtigen, auch vor ihrem Beitritt.

## Ausgabe hinzufügen

1. Öffne die Gruppe und wähle **Ausgabe hinzufügen**.
2. Gib Beschreibung, Betrag und Währung an. Die App schlägt das heutige Datum und dich als zahlende Person vor. Du kannst beides ändern und eine Kategorie ergänzen.
3. Tippe auf die Namen der Beteiligten. Wähle **Gleichmäßig**, **Beträge**, **Prozent** oder **Anteile**. Prüfe die Beträge und speichere.

Bei 120 Euro für drei Personen ergeben gleiche Anteile je 40 Euro. Mit den Anteilen 2, 1 und 1 entfallen 60, 30 und 30 Euro auf die drei Personen. Bei Prozenten muss die Summe 100 ergeben. Für Beträge und Prozente verteilt die App den Rest automatisch auf noch unbearbeitete Felder. Bei der Verteilung nach Gewichten erhalten die größten Bruchteile zuerst eine zusätzliche Einheit. Bei Gleichstand zählt die Reihenfolge der Personen.

Die Anzeige berücksichtigt die Nachkommastellen der Währung. Es findet keine Umrechnung statt. Gespeichert werden die endgültigen Beträge. Beim Bearbeiten oder Wiederholen erscheinen sie deshalb als individuelle Beträge.

## Suchen und bearbeiten

Suche nach Beschreibung, Kategorie oder Zahler. Kombiniere die Suche mit Filtern für Kategorie, Zahler, Währung und Zeitraum. Die Summen gelten für die sichtbaren Ausgaben je Währung. Öffne eine Ausgabe, um die ursprüngliche Aufteilung, Änderungen und die aktuelle Fassung zu sehen. Unter **Gelöschte Ausgaben** bleiben aufgehobene Einträge nachvollziehbar.

**Ausgabe wiederholen** übernimmt die Daten mit dem heutigen Datum. **Ausgabe bearbeiten** erzeugt eine Korrektur mit optionaler Begründung. **Entfernen** hebt den Eintrag auf. Die ursprüngliche Buchung bleibt erhalten.

## Salden ausgleichen

Überweise den Betrag außerhalb der App. Trage anschließend unter **Zahlung eintragen** den tatsächlich gezahlten Betrag ein. Bei 10 Euro offenem Saldo und 3,25 Euro Zahlung bleiben 6,75 Euro. Der Ausgleich verändert die Salden und lässt die Ausgabensumme bestehen.

Vergleiche parallel erfasste Zahlungen mit deinen Überweisungen. Hat die zahlende Person dieselbe Zahlung zweimal erfasst, kann sie im **Zahlungsverlauf** den falschen Eintrag stornieren. Ein Storno löst keine Rücküberweisung aus. Bei einem früher deaktivierten Platz kann die Gruppenleitung **Platz wieder öffnen** wählen und eine neue Einladung ausstellen. Der Saldo bleibt am Platz.

Im Dashboard bleiben archivierte Gruppen in der Summe. Die Archivwahl gilt nur für dieses Gerät und wird beim Import der Identität zurückgesetzt.

## Teilen und importieren

Unter **Abrechnung teilen und CSV exportieren** kannst du Namen, Salden und Vorschläge vor dem Teilen prüfen. Die unverschlüsselte CSV enthält außerdem Beschreibungen, Kategorien, eine Zeile pro positivem Ausgabenanteil und Zahlungseinträge. Gib sie nur an vertraute Personen weiter. Für den Gerätewechsel brauchst du die [verschlüsselte Sicherung](../identity-backup.md).

1. Öffne in der Zielgruppe **Splitwise-CSV importieren** und wähle den UTF-8-Gruppenexport. Unterstützt werden deutsche und englische Kopfzeilen, Komma oder Semikolon, bis zu 2 MB, 100 Personen und 1.000 Buchungen.
2. Ordne jeder Personenspalte einen eigenen Platz zu. Die Gruppenleitung kann fehlende Plätze direkt anlegen. Prüfe die Zuordnung auch bei automatisch erkannten Namen.
3. Vergleiche Beträge und Zahler mit dem Original. Die App leitet die Aufteilung aus Kosten und Nettobeträgen ab und setzt einen einzelnen Zahler voraus. Zeilen ohne eindeutigen positiven Nettobetrag oder mit fehlerhaften Summen bleiben gesperrt. Mögliche Dubletten sind abgewählt.
4. Bestätige nur die gewünschten Zeilen. Die lokale Speicherung erfolgt gemeinsam. Die Gruppe synchronisiert die signierten Einträge. Als Zahlung erkannte Zeilen werden als importierte Buchungen ausgewiesen und zählen nur zu den Salden. Bei Fehlern entferne den Eintrag und importiere die geprüfte Zeile erneut.

## Was intern passiert

```mermaid
sequenceDiagram
    actor Person
    participant UI
    participant Kern
    participant Speicher
    participant Relay
    Person->>UI: Zahler, Betrag und Anteile
    UI->>Kern: Ausgabe anlegen
    Kern->>Kern: Teilnehmer und Summe prüfen
    Kern->>Kern: ExpenseCreated signieren
    Kern->>Speicher: Lokal sichern
    Kern-->>UI: Salden neu berechnen
    Kern->>Relay: Verschlüsselt senden
```

## Feste Regeln

- Beträge sind positiv und ganzzahlig in der kleinsten Währungseinheit.
- Die Anteile sind mindestens null und ergeben zusammen den Betrag.
- Zahler und Beteiligte müssen im maßgeblichen Verlauf vorhanden und aktiv sein.
- Bei gleichzeitigen Korrekturen gelten die [Prüfregeln](../design/04-ledger-validation.md).
- Alle Salden pro Währung ergeben zusammen null.
