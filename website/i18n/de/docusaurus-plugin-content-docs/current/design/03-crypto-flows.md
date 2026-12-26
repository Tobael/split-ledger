# Schlüssel und Verschlüsselung

Die Signatur belegt den Ursprung einer Ausgabe, der Gruppenschlüssel schützt ihren Inhalt. Die Einladung erlaubt die Übernahme eines Platzes. Persönliche Links gelten einmal, wiederverwendbare Gruppenlinks für mehrere Identitäten.

## Verfahren

| Zweck | Verfahren |
|---|---|
| Identitäten und Geräte | ML-DSA-65 (FIPS 204) |
| Geräteschlüsselaustausch | ML-KEM-768 (FIPS 203) |
| Vorgangs-IDs und Prüfwerte | SHA-256 |
| Relay-Nutzdaten | AES-256-GCM |
| Gruppenschlüssel ableiten | HKDF-SHA-256 |
| Zufall | Kryptografische Zufallsquelle der Plattform |
| Einladungen | Versioniertes CBOR (RFC 8949), AES-256-GCM |

[Kryptografische Agilität und Schlüsselwechsel](15-cryptographic-agility.md) beschreibt das Schlüsselmodell und künftige Schlüsselwechsel. Die kanonische Kodierung braucht eine Version und plattformübergreifende Testvektoren. Die zufällige Reihenfolge von JSON-Feldern darf die signierten Bytes nicht bestimmen.

## Identität erstellen

```mermaid
sequenceDiagram
    participant App
    participant Speicher as IndexedDB
    App->>App: Stammschlüsselpaar erzeugen
    App->>App: Unabhängige Signatur- und KEM-Schlüssel erzeugen
    App->>App: Stammidentität und Gerät signieren Freigabe
    App->>Speicher: Private Schlüssel speichern
```

Browser und PWA nutzen ihre jeweilige IndexedDB. Die App beantragt dauerhaften Speicher und bietet verschlüsselte Sicherungen an.

## Vorgänge signieren

1. Befehl und Nutzdaten prüfen.
2. Versionierten Inhalt mit den bekannten Vorgängern bilden.
3. Kanonisch kodieren.
4. Hash als `operationId` berechnen.
5. Mit dem autorisierten ML-DSA-65-Geräteschlüssel den kanonischen Vorgang samt Domänenpräfix signieren.
6. Vor dem Senden lokal speichern.

## Platz übernehmen

```mermaid
sequenceDiagram
    actor Ersteller
    participant A as Erstellende App
    participant B as Empfangende App
    participant Relay
    Ersteller->>A: Einladung ausstellen
    A->>A: Berechtigung und Geheimnis erzeugen
    A->>Relay: Ausstellung verschlüsselt senden
    A-->>B: HTTPS-Link mit Geheimnis teilen
    B->>B: Identität laden oder erstellen
    B->>B: Berechtigung prüfen und Platz wählen
    B->>B: Übernahme mit gebundenem Nachweis signieren
    B->>Relay: Signierte Übernahme verschlüsselt senden
    B->>B: Gerät aufnehmen
```

Persönliche und wiederverwendbare Links nutzen einen eigenen öffentlichen ML-DSA-65-Schlüssel und einen gebundenen Signaturnachweis. Der Seed bleibt in der verschlüsselten Einladung. Die signierte Übernahme ermöglicht den sofortigen Beitritt. Ein Widerruf lässt bereits belegte Plätze bestehen. Eine neue persönliche Einladung widerruft ihre offene Vorgängerin.

## Verschlüsselung für das Relay

Jeder Vorgang erhält eine frische zufällige Nonce. Relay-Hüllen authentifizieren Formatversion, Gruppen-UUID, Datensatz-ID und aktuellen Namespace.

`groupSecret` und `relayGroupCapability` sind unabhängige Zufallswerte pro Gruppe. Die Plattform speichert sie getrennt von den Vorgängen. Sie dürfen nie aus der öffentlichen Gruppen-ID abgeleitet werden. Dauerhafter Speicher senkt das Risiko automatischer Löschung. Die Sicherheitsgrenze bleibt der Browserkontext.

## Identitätswechsel

Geräteübertragung, Export und Import sowie die Neuzuweisung eines Platzes sind getrennte Verfahren. Gruppenschlüssel-Epochen unterstützen Änderungen der Mitgliedschaft. Künftige Schlüsselwechsel stehen im [Schlüsselentwurf](15-cryptographic-agility.md).
