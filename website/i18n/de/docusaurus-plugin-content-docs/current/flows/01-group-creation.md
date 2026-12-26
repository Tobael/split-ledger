---
mdx:
  format: mdx
---

import useDocusaurusContext from '@docusaurus/useDocusaurusContext';

# Gruppe erstellen

Du kannst alle Mitreisenden eintragen und Ausgaben erfassen, bevor jemand die Einladung annimmt.

## So geht’s

1. Öffne <a href={useDocusaurusContext().siteConfig.url}>Fair Money</a> in deinem üblichen Browser. Wähle beim ersten Besuch einen Anzeigenamen und **Identität erstellen**.
2. Wähle **Neue Gruppe**, gib einen Namen ein und speichere. Die Währung wählst du bei jeder Ausgabe.
3. Öffne die Gruppe und trage über **Teilnehmer hinzufügen** die anderen Personen ein.

Dein Platz ist bereits belegt. Alle anderen kannst du sofort bei Ausgaben und Salden berücksichtigen. Beim späteren Beitritt bleiben ihre bisherigen Anteile erhalten.

## Was intern passiert

```mermaid
sequenceDiagram
    actor Person
    participant UI as Oberfläche
    participant Kern
    participant Speicher
    participant Relay
    Person->>UI: Gruppenname
    UI->>Kern: Gruppe anlegen
    Kern->>Kern: Eigenen Platz anlegen und Gerät zulassen
    Kern->>Kern: Vorgänge signieren
    Kern->>Speicher: Lokal sichern
    Kern-->>UI: Gruppe sofort anzeigen
    Person->>UI: Personen hinzufügen
    UI->>Kern: Freie Plätze anlegen
    Kern->>Speicher: Signierte Vorgänge sichern
    Kern->>Relay: Bei Verbindung verschlüsselt senden
```

Das [Teilnehmermodell](../design/02-data-models.md) erklärt, wie der Platz bei einem Wechsel von Gerät oder Identität erhalten bleibt.

## Prüfungen

- Gruppen- und Teilnehmernamen halten die Längengrenzen ein.
- Teilnehmer-IDs sind zufällig und eindeutig.
- Der erste Vorgang hat keine Vorgänger.
- Das autorisierte Gerät des Erstellers signiert die später angelegten Plätze.
- Ein Ausfall des Relays macht die lokale Erstellung nicht rückgängig.
