# Synchronisationsprotokoll

Zwei Reisende können offline verschiedene Ausgaben eintragen. Ihre Geräte tauschen verschlüsselte, über den Inhalt identifizierte Vorgänge aus, prüfen sie und vereinigen die Mengen. Dieselben gültigen Vorgänge ergeben dieselben Salden.

## Ablauf

```mermaid
sequenceDiagram
    participant Client
    participant Relay
    Client->>Relay: Gruppenzugang nachweisen
    Client->>Relay: Vorgangs-IDs seitenweise abrufen
    Relay-->>Client: Verfügbare IDs
    Client->>Relay: Fehlende Vorgänge anfordern
    Relay-->>Client: Verschlüsselte Vorgänge
    Client->>Client: Entschlüsseln und prüfen
    Client->>Relay: Fehlende lokale Vorgänge senden
    Client->>Relay: Zur Kontrolle erneut abrufen
    Client->>Client: Mengen vereinigen und Zustand berechnen
```

## Anforderungen

- Die authentifizierte Vorgangs-ID verhindert Mehrfachzählung. Der Abruf erfolgt in begrenzten Seiten.
- Gleichzeitige Zulassungsanfragen für Abonnement und Abruf teilen sich einen Nachweis. Die offene Anfrage wird einmal wiederholt. Doppelte Antworten dürfen die spätere Kontrollabfrage nicht abschließen.
- Clients lesen alle verfügbaren Seiten. Unvollständige Mengen warten auf fehlende Vorgänger. Ungültige Daten werden lokal isoliert oder verworfen.
- Lokale Befehle bleiben offline verfügbar. Die App startet den Abgleich beim Start, regelmäßig, bei Wiederverbindung und bei Rückkehr in den Vordergrund. Netzwerkanfragen haben Fristen.
- Relay-Fehler löschen keine akzeptierten lokalen Vorgänge. Nach jeder Wiederverbindung vergleicht der Client die verfügbaren IDs mit dem lokalen Verlauf und sendet fehlende lokale Vorgänge. Ein leeres Relay erhält den vollständigen vorhandenen Verlauf.
- Ein Mitglied mit ausreichend vollständiger Kopie kann ein neues oder ersetztes Relay befüllen. Fehlen Daten, bittet die App ein Mitglied mit dem fehlenden Verlauf, online zu kommen.

Unabhängige Vorgänge werden gemeinsam in kausaler Reihenfolge geprüft und atomar gespeichert. Ungültige Vorgänger schließen nur abhängige Zweige aus. Der Client überträgt höchstens 32 verschlüsselte Vorgänge gleichzeitig, prüft die Speicherung über IDs und wiederholt fehlende Vorgänge nach vorübergehenden Limits.

## Konvergenz

Bei gleicher Protokollversion und gleicher gültiger Menge müssen ehrliche Clients denselben Zustand berechnen. Eigenschaftstests variieren Reihenfolge, Duplikate, Verzögerungen und parallele Zweige.

Relay-Speicherung erleichtert zeitversetzten Austausch. Die Korrektheit bleibt davon unabhängig. Optimierungen mit Abrufmarken, Graphendpunkten oder Mengenabgleich müssen die vollständige Wiederbefüllung aus lokalem Speicher erhalten.

## Gruppengeheimnisse

Ein Schlüssel zum Lesen berechtigt noch nicht zum Schreiben. Signaturen und die aus dem Verlauf abgeleiteten Rechte entscheiden über Änderungen.

## Versionen

Vorgänge enthalten die Protokollversion und das authentifizierte Signaturverfahren ML-DSA-65. Gruppenzugänge legen die authentifizierte Relay-Verschlüsselung fest. Clients lehnen nicht unterstützte Versionen und ungültige Vorgänge ab. Details stehen in der [Spezifikation](../protocol/v3/README.md).

Nach einem Schlüsselwechsel werden die früheren Relay-Zugänge lokal gehalten, damit Mitglieder den signierten Wechsel noch erhalten können. Nur der alte kausale Verlauf bis zum Wechsel wird unter dem Vorgängerschlüssel erneut veröffentlicht. Aktuelle Vorgänge werden unter dem neuen Schlüssel und Namespace übertragen.
