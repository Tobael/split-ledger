# Vorgänge prüfen

Vor der Berechnung von Salden prüft ein Gerät jeden empfangenen Vorgang. Maßgeblich sind die Rechte im Zustand seiner bekannten Vorgänger. Die Ankunftsreihenfolge spielt keine Rolle.

```mermaid
flowchart TD
    Input[Ungeprüfte Bytes] --> Envelope[Nachrichtenformat prüfen]
    Envelope --> Decode[Vorgang dekodieren]
    Decode --> Hash[ID prüfen]
    Hash --> Signature[Signatur prüfen]
    Signature --> Parents[Vorgänger auflösen]
    Parents --> Authorization[Berechtigung prüfen]
    Authorization --> Payload[Nutzdaten prüfen]
    Payload --> Accept[Vorgang übernehmen]
```

Bei jedem Fehler bleibt die akzeptierte Menge unverändert.

## Allgemeine Regeln

- Die Protokollversion wird unterstützt. IDs, Schlüssel, Zähler, Zeitstempel, Vorgänger und Nutzdaten erfüllen strikte Schemata.
- Die ID passt zum kanonischen unsignierten Inhalt, die Signatur zum Akteur und zur Gruppe.
- Außer der einmaligen Gruppenerstellung hat jeder Vorgang bekannte Vorgänger.
- Der Akteur muss in deren kausalem Zustand autorisiert sein.
- Für unbekannte Felder gelten die Versionsregeln. Sie genießen kein automatisches Vertrauen.

## Berechtigungen

| Vorgang | Erforderliche Berechtigung |
|---|---|
| Platz anlegen, umbenennen oder sperren | Gruppenersteller |
| Einladung ausstellen oder widerrufen | Gruppenersteller |
| Platz anfragen | Aktive passende Einladung und Signatur der beitretenden Stammidentität |
| Belegten Platz zurücksetzen | Ausdrücklicher Eingriff des Erstellers, endgültige Regel noch offen |
| Ausgabe erstellen | Aktives Gerät eines aktiven Teilnehmers |
| Korrigieren oder aufheben | Zusätzlich durch die signierte Bearbeitungsregel zugelassen |
| Ausgleich erfassen | Autorisiertes Gerät der zahlenden Person |
| Deaktivierten Platz öffnen | Gruppenleitung, neue Einladung für die Übernahme erforderlich |
| Zahlungseintrag stornieren | Autorisiertes Gerät der ursprünglich zahlenden Identität am selben Platz |
| Zahlung widersprechen | Autorisiertes Gerät des Empfängers |
| Gerät zulassen | Zugehörige Stammidentität und Besitznachweis des Geräteschlüssels |
| Gerät widerrufen | Stammidentität oder ein anderes zugelassenes Gerät derselben Identität |

## Wirksame Ausgaben

`ExpenseCorrected` und `ExpenseVoided` verweisen auf die signierte Erstellungs-ID. Die Korrektur mit dem größten Paar `(lamportClock, operationId)` gilt. `ExpenseVoided` hebt die ursprüngliche Ausgabe auf. Frühere Vorgänge bleiben unverändert. Nur wirksame Ausgaben zählen für die Salden.

## Gesamtprüfung

Die Prüfung ordnet Vorgänge topologisch nach ihren Vorgängern. Bei parallelen Vorgängen entscheidet nur bei Bedarf die festgelegte Reihenfolge. Lamport-Zähler helfen beim Sortieren, beweisen aber keine Abstammung. Siehe [Berechtigungsregeln](../protocol/v3/README.md#berechtigungen) und [Synchronisation](05-sync-protocol.md).

Alle Gruppen verwenden die Sicherheitsrichtlinie 1. Widerrufe und das Entfernen eines Teilnehmers binden den bekannten kausalen Verlauf. Finanzvorgänge der betroffenen Identität außerhalb dieses Verlaufs wirken sich nicht auf die Salden aus.

Die Zahlungsprojektion begrenzt Beträge in allen Gruppen auf den kausalen und anhand der Vorgangsreihenfolge berechneten offenen Saldo. Überzählige Ansprüche bleiben ohne Saldoeffekt im signierten Verlauf. Widerspruch und Storno machen nur angerechnete Zahlungen rückgängig.
