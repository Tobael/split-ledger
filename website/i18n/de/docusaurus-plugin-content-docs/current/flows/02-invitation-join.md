# Einladen und beitreten

Wer die Gruppe erstellt hat, kann anderen Zugriff auf den gemeinsamen Verlauf geben. Eine Einladung erlaubt die Übernahme eines Teilnehmerplatzes. Einen offenen Gruppenlink können mehrere Personen verwenden.

## Einladung teilen

1. Öffne die Gruppe und suche die Person.
2. Wähle neben dem Namen **Einladung erstellen**. Sollen die Empfänger ihren Platz selbst wählen, nutze **Offenen Gruppenlink erstellen**.
3. Sende den vollständigen persönlichen Link direkt an die betreffende Person. Im Gruppenchat reicht ein offener Link für alle. Jede neue Identität kann einen freien, zulässigen Platz übernehmen. Weitere offene Links lassen ältere Links gültig, bis du sie widerrufst.

## Gruppe beitreten

1. Öffne den Link oder füge ihn unter **Gruppe beitreten** in der installierten App oder im gewohnten Browser ein.
2. Erstelle oder importiere bei Bedarf deine Identität. Prüfe die Relay-Adresse und bestätige die Verbindung. Wähle **Einladung laden**.
3. Prüfe den Namen. Bei offenen Links wählst du deinen Namen aus den freien Plätzen.
4. Wähle **Gruppe beitreten**. Mit einem gültigen Link trittst du sofort bei, auch wenn der Gruppenersteller offline ist. Die Gruppe zeigt die bisherigen Ausgaben und Salden deines Platzes.
5. Öffne die Gruppe künftig über das App-Symbol oder die auf der Bestätigungsseite angezeigte Hauptadresse. Den Link brauchst du nur zum ersten Beitritt.

Persönliche Einladungen gelten einmal. Offene Links gelten bis zum Widerruf, auch für später ergänzte Plätze. Ein signierter Gruppenschlüsselwechsel widerruft frühere aktive Einladungen. Erstelle anschließend einen neuen Link. Ist alles belegt, bitte den Ersteller, deinen Platz hinzuzufügen. Teile Links nur mit den vorgesehenen Personen. Bist du bereits Mitglied, kannst du die Gruppe direkt öffnen. Mit einer anderen Identität erhältst du bei einem verbrauchten Link Hinweise zum Identitätswechsel oder zu einer neuen Einladung.

## App installieren

Kopiere den vollständigen Link vor dem App-Wechsel. Mobil erscheinen Installationshinweise bei der Einrichtung, nach dem Beitritt, in der Übersicht und in den Einstellungen.

- **iPhone und iPad** – Öffne Fair Money in Safari. Tippe auf **Teilen** und **Zum Home-Bildschirm**. Aktiviere gegebenenfalls **Als Web-App öffnen**. [Anleitung von Apple](https://support.apple.com/de-de/guide/iphone/open-as-web-app-iphea86e5236/ios)
- **Android** – Tippe auf **Jetzt installieren**, falls angeboten. Alternativ findest du im Browsermenü **App installieren** oder **Zum Startbildschirm hinzufügen**.
- **Desktop** – Nutze die Installationsfunktion des Browsers.

Starte Fair Money über das App-Symbol und erstelle oder importiere dort deine Identität. Hast du schon Gruppen im Browser, exportiere sie vor dem Wechsel unter **Einstellungen** im Abschnitt **Datenübertragung**. Importiere die verschlüsselte Datei, falls die Gruppen in der App fehlen.

## Wenn der Messenger einen eigenen Browser öffnet

Unter Android können Links derselben Website direkt in der als WebAPK installierten App starten. Auf dem iPhone und iPad kann eine über Safari installierte Web-App externe Einladungen nicht automatisch übernehmen. Messenger öffnen mitunter einen eigenen Browser mit getrenntem Speicher. [Linkbehandlung bei PWAs](https://web.dev/learn/pwa/os-integration)

Erkennt Fair Money einen eingebetteten Browser, wähle **Einladung kopieren** und folge den Hinweisen für Safari oder Chrome. **Trotzdem hier fortfahren** blendet die Warnung für diese Sitzung aus. Prüfe die angezeigte Identität auch ohne Warnung, weil sich manche Messenger wie normale Browser verhalten.

Siehst du eine falsche Identität oder die Begrüßung, kopiere den vollständigen Originallink und füge ihn unter **Gruppe beitreten** in deiner üblichen App ein. Alles nach `#` muss mit, denn dort steckt der Schlüssel. Falls das automatische Kopieren scheitert, markiere und kopiere den Link von Hand.

Das authentifizierte CBOR-Format verkürzt Links. Siehe die [Regeln für Einladungen](../protocol/v3/README.md#einladungen-und-ihre-gültigkeit).

## Verlorene Einladung

**Einladung ersetzen** widerruft offene persönliche Einladungen für den freien Platz und erstellt eine neue. **Alle offenen Einladungen widerrufen** funktioniert auch bei voller Gruppe. Danach kannst du einen neuen Gruppenlink erstellen. Frühere Ausgaben und Salden behalten ihre Teilnehmer-ID. Bei verlorener Identität importierst du deine Sicherung oder bittest den Ersteller, deinen Platz ausdrücklich neu zuzuweisen.

## Was intern passiert

```mermaid
sequenceDiagram
    actor Ersteller
    participant App
    participant InviteURL as HTTPS-Link
    actor Gast
    participant Client as Browser oder PWA
    participant Relay
    Ersteller->>App: Persönliche oder offene Einladung
    App->>App: Berechtigung erteilen
    App->>Relay: Ausstellung verschlüsselt senden
    App-->>InviteURL: Einladung teilen
    Gast->>InviteURL: Im Messenger öffnen
    InviteURL->>Client: Beitrittsseite öffnen
    Client->>Relay: Verlauf abrufen
    Client->>Client: Entschlüsseln und Berechtigung prüfen
    opt Offener Link
        Client-->>Gast: Freie Plätze zeigen
        Gast->>Client: Platz wählen
    end
    Gast->>Client: Identität und Übernahme bestätigen
    Client->>Relay: Signierte Übernahme senden
    Client->>Client: Gerät aufnehmen
```

## Wann der Beitritt scheitert

- Ungültige Signatur, fehlender Schlüssel, fehlerhafter Link oder unbekanntes Format.
- Widerrufene, verbrauchte oder für eine andere Gruppe oder einen anderen Platz bestimmte Berechtigung. Ein angezeigtes Ablaufdatum ist nur ein Hinweis.
- Belegter oder deaktivierter Platz oder kein geeigneter Platz für einen offenen Link.
- Das Geheimnis passt nicht zum signierten Prüfwert oder die Signatur der beitretenden Identität ist ungültig.

Fehlt dem Relay der Verlauf, muss ein Mitglied mit diesen Daten online kommen. Die App zeigt diesen vorübergehenden Zustand an.
