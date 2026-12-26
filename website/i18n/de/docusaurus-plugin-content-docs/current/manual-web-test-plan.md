# Manueller Prüfplan für die Web-App

Prüfe die bereitgestellte HTTPS-App im Browser und als installierte PWA. Nutze zwei getrennte Browserprofile oder Geräte mit tatsächlich isolierter IndexedDB und verschiedenen Identitäten.

## Erste Prüfung der Bereitstellung

1. Öffne die Webdomain. Die Einrichtung muss ohne Konsolenfehler starten.
2. Prüfe HTTP 200 und die Zustandsantwort unter `https://<relay-domain>/api/v3/health`.
3. Im Projektbetrieb muss `/api/v3/admin/storage` ohne Anmeldung `401` liefern. Mit Verwaltungstoken dürfen nur Anzahlen, Bytes, Zeitstempel und undurchsichtige Bereichs-IDs erscheinen.
4. Prüfe die Verbindung zu `wss://<relay-domain>/ws/v3` über die Relay-Domain.
5. Lege eine Identität an und lade neu. Die Identität muss erhalten bleiben.

## Persönliche Einladung

1. Erstelle auf A eine Gruppe mit benannten freien Plätzen.
2. Erstelle für eine Person eine Einladung und öffne sie auf B.
3. Nimm A offline, sobald das Relay die Einladung hat. Auf B darf nur der vorgesehene Platz erscheinen. Wähle einmal **Gruppe beitreten** und prüfe, ob die Gruppe geöffnet, das Gerät aufgenommen und die Gruppe in der Übersicht angezeigt wird.
4. Öffne den Link in einem isolierten Profil. Die erneute Übernahme muss scheitern.
5. Ersetze eine ungenutzte Einladung. Nur der neue Link darf funktionieren.
6. Prüfe das authentifizierte Präfix `9.` vor einem Gruppenschlüsselwechsel und `10.` danach. Ungültige oder nicht unterstützte Formate müssen abgelehnt werden.

## Offene Gruppeneinladung

1. Erstelle mindestens zwei freie Plätze und einen offenen Link mit Präfix `9.` beziehungsweise `10.` nach einem Schlüsselwechsel. Teile dieselbe vollständige URL über WhatsApp mit zwei verschiedenen Identitäten.
2. Öffne den Link auf B. Übernimm einen freien Platz, während A offline ist. Die Gruppe muss sich öffnen und der andere Platz frei bleiben.
3. Übernimm mit demselben Link auf C den anderen Platz. Verbinde A wieder und prüfe, ob beide Personen erscheinen. Auf B soll der Link die vorhandene Gruppe öffnen.
4. Öffne den Link bei voller Gruppe mit einer dritten Identität. Prüfe den Hinweis auf fehlende Plätze. Lege einen neuen Platz an und übernimm ihn mit demselben Link.
5. Übernimm gleichzeitig verschiedene Plätze auf zwei Geräten. Prüfe die Übereinstimmung. Wiederhole den Versuch für denselben Platz. Eine Identität erhält ihn, die andere kann einen freien Platz wählen.
6. Setze einen belegten Platz zurück. Der alte Link darf ihn nicht mehr vergeben. Prüfe, dass eine neue Einladung den bisherigen Verlauf erhält.
7. Wähle bei voller Gruppe **Alle offenen Einladungen widerrufen**. Ergänze einen Platz. Alte Links müssen als widerrufen gelten.

## Ausgaben und Korrekturen

1. Erstelle eine Ausgabe mit belegten und freien Plätzen.
2. Wähle die individuelle Aufteilung und schließe eine Person aus.
3. Prüfe die Neuverteilung und bearbeite jeden verbleibenden Anteil.
4. Speichere und öffne die Bearbeitung erneut. Die gespeicherten Werte müssen vorausgefüllt sein.
5. Ändere Beschreibung, Betrag, Zahler und Anteile. Vergleiche beide Geräte.
6. Entferne die Ausgabe. Die Aufhebung muss sie ausblenden und den Verlauf erhalten.

## Ausgleich

1. Lege eine Ausgabe von 20 € für zwei Personen an. Prüfe auf beiden Geräten, dass nur die zahlende Person den Ausgleich über 10 € erfassen kann.
2. Versuche 10,01 €. Die Bestätigung muss gesperrt bleiben. Trage 3,25 € ein und prüfe 6,75 € Restbetrag auf beiden Geräten.
3. Archiviere die Gruppe auf A. Lade neu und prüfe, dass die Summe unverändert ist und die Gruppe auf B in der normalen Liste bleibt.
4. Stelle die Gruppe auf A wieder her, trage den Rest ein und prüfe den ausgeglichenen Saldo und zwei Zahlungen im Verlauf.
5. Erfasse in einer separaten Testgruppe auf zwei Geräten derselben zahlenden Person offline je eine Zahlung in derselben Währung. Nach dem Abgleich müssen beide Einträge erhalten und als parallel markiert sein. Prüfe, dass aufeinanderfolgende Zahlungen ohne Warnung erscheinen.

## Ausgaben und Datenaustausch

1. Teile 1,001 KWD zu 25 und 75 Prozent auf. Erwartet werden 0,250 und 0,751. Wiederhole die Ausgabe, prüfe das Datum und teste Anteile von 2 zu 1. Verwende für JPY nur ganze Einheiten.
2. Filtere nach Person, Datum, Währung und Kategorie. Korrigiere und entferne eine Ausgabe. Prüfe Original, Korrektur, Aufhebung und Summen nach dem Neustart.
3. Importiere eine Testdatei mit einer Dublette und einer unausgeglichenen Zeile. Prüfe Zuordnung, Abbruch, erneuten Import und den Abgleich auf dem zweiten Gerät. Vergleiche die CSV mit der Abrechnungsvorschau.
4. Storniere eine doppelte Testzahlung mit dem ursprünglichen Zahler. Prüfe auf dem anderen Gerät den Saldo. Öffne als Gruppenleitung einen deaktivierten Platz und prüfe, dass nur eine neu ausgestellte Einladung funktioniert.
5. Öffne zwei Fenster desselben Testprofils und stelle einen aktualisierten kompatiblen v3-Build bereit. Prüfe Identität, Gruppe und Einstellungen. Prüfe bei einem Update den automatischen Wechsel im unberührten Fenster einschließlich URL-Fragment. Ein offener Entwurf im zweiten Fenster muss bis zum Seitenwechsel erhalten bleiben. Prüfe das manuelle Neuladen in den Einstellungen und den nächsten Offlinestart.

## Austauschbares Relay

1. Behalte auf A eine vollständige Gruppe. Halte das Relay in einer Testumgebung an oder leere dort die Datenbank.
2. Öffne zuerst B und prüfe den Hinweis, dass ein anderes Mitglied online kommen muss.
3. Bringe A online und warte den Abgleich ab.
4. Prüfe, dass A den Verlauf erneut sendet und B ihn ohne Serversicherung erhält.
5. Stoppe das Relay und prüfe, dass lokale Gruppen, Ausgaben und Salden nutzbar bleiben.

## Identität und Geräteübertragung

1. Exportiere auf A die passwortgeschützte Datei. Die vollständige Identität darf nicht als QR-Code angeboten werden.
2. Trenne das Relay und importiere in ein leeres Profil B. Gruppen und Ausgaben müssen sofort erscheinen. B braucht einen eigenen öffentlichen Geräteschlüssel.
3. Trage auf beiden Geräten offline Ausgaben und Korrekturen ein. Verbinde das Relay, warte den Abgleich ab, lade neu und vergleiche die Daten.
4. Nutze für Schritte 4 und 5 ein separates Profilpaar, damit die ursprünglichen Geräte ab Schritt 6 einsatzbereit sind. Trenne A vom Relay und widerrufe B. Prüfe die lokale Speicherung ohne Relay-Fehlermeldung. Verbinde beide Geräte erneut.
5. B muss den Widerruf anzeigen und Bearbeitung und Verwaltung sperren. A bleibt nutzbar. Frühere Vorgänge von B bleiben sichtbar.
6. Erstelle nach dem Export je eine Gruppe auf den ursprünglichen Geräten A und B. Beide Gruppen müssen nach dem Abgleich ohne neuen Export auf beiden Geräten bearbeitbar sein. Wiederhole den Test mit einer per Einladung beigetretenen Gruppe.
7. Lösche auf B eine Gruppe lokal, lade neu und synchronisiere. Nur A behält die Gruppe. Entferne vorübergehend den Ursprung einer Gruppe vom Test-Relay. Prüfe den Wartehinweis und die Wiederherstellung durch ein vollständiges Mitglied ohne neuen Export.
8. Importiere eine fehlerhafte Sicherung. Bestehende Identität, Geräte, Verzeichnis und Gruppen müssen erhalten bleiben. Verwende eine vollständige authentifizierte Sicherung mit Verlauf.
9. Prüfe ML-DSA-65 für Stamm- und Geräteschlüssel sowie den unabhängigen ML-KEM-768-Geräteschlüssel. Eine Sicherung mit nicht unterstützter Version darf lokale Daten nicht ersetzen.
10. Prüfe, dass eine Einladung mit nicht unterstütztem Format abgelehnt wird und eine gültige Einladung den sofortigen Beitritt ermöglicht. Die Navigation muss das vollständige Fragment erhalten.

## Gruppenschlüsselwechsel

1. Erstelle eine Gruppe mit drei bestätigten Mitgliedern und synchronisiere ihre Geräte.
2. Entferne ein Mitglied als Ersteller. Prüfe, dass seine neuen Finanzvorgänge nach dem kausalen Ausschluss keine Wirkung haben.
3. Sobald die verbleibenden Mitglieder passende Geräteschlüssel veröffentlicht haben, prüfe den Wechsel auf die neue Schlüsselepoche. Neue Einladungen verwenden `10.`.
4. Prüfe, dass ein zwischenzeitlich offline gebliebenes Mitglied den Wechsel beim Abgleich erhält und den Verlauf weiterhin nutzen kann. Das entfernte Mitglied erhält keine neuen Epochenschlüssel.

## Messenger unter iOS und Android

1. Teste vor echten Links in einer frischen Sitzung ein harmloses synthetisches Fragment. Die App muss direkt laden, die Markierung in der endgültigen Browser-URL erhalten bleiben und in HTTP-Pfad und Abfrage fehlen.
2. Sende persönliche und offene HTTPS-Links über die zu prüfenden Messenger. Öffne sie im eingebetteten Browser und prüfe jeweils das vollständige Fragment.
3. Prüfe bei Erkennung die Hinweise für Safari oder Chrome und die Kopierfunktion. Wähle **Trotzdem hier fortfahren**. Beim Navigieren müssen Warnung und Installationsempfehlung ausgeblendet bleiben. Notiere nicht erkannte Messenger.
4. Eine in Safari erstellte Identität darf im getrennten eingebetteten Browser nicht fälschlich als vorhanden erscheinen.
5. Notiere entfernte Fragmente und separate Browser. Füge die vollständige URL unter **Gruppe beitreten** in der installierten App ein und prüfe die lokale Identität.
6. Prüfe bei einer synthetischen Einladung öffentliches Logo, allgemeine Beitrittshinweise und vollständigen Link beim Öffnen.
7. Blockiere den Einstellungsspeicher. Wechsle Sprache und Relay. Die Einstellungen müssen die Gültigkeit bis zum Neuladen erklären. Bei funktionierender IndexedDB müssen Gruppe und Identität erhalten bleiben.
8. Blockiere IndexedDB-Schreibzugriffe in einem leeren Profil. Prüfe Kopieren und Wiederholen. Verweigere die Zwischenablage und teste manuelles Kopieren.

## Installation und Speicher

1. Prüfe Einrichtung, Übersicht, Beitrittsbestätigung und Einstellungen. Auf iPhone und iPad einschließlich Desktopmodus müssen Safari-Hinweise erscheinen. Wähle **Teilen**, **Zum Home-Bildschirm** und gegebenenfalls **Als Web-App öffnen**. Prüfe auf Android den verfügbaren Systemdialog und nach Abbruch die Anleitung. Desktopfenster jeder Breite sollen keine Empfehlung zeigen, die Browserinstallation aber erlauben. Prüfe Symbol, eigenständige Ansicht und ausbleibende Hinweise in der installierten App.
2. Starte über das Symbol, erstelle oder importiere die Identität und prüfe Speicherstatus und erneute Anfrage. Notiere Ergebnis und Betriebssystemversion.
3. Erstelle Gruppe und Ausgabe. Warte die Installation des Service Workers ab. Schließe die App, aktiviere Flugmodus und starte über das Symbol. Prüfe Identität, Daten und bisher nie aufgerufene Seiten. Korrigiere eine Ausgabe und lade erneut offline.
4. Verbinde das Gerät und prüfe die Korrektur bei einem anderen Mitglied. Stelle einen neuen Build bereit. Schließe alle alten Fenster desselben Kontexts und öffne erneut. Schlüssel und Verlauf müssen erhalten bleiben.
5. Nutze Safari täglich, die installierte iOS-App über sieben Tage lang gar nicht. Öffne die App offline. Protokolliere Zeitraum, Speicherzusage, Identität und Verlauf getrennt von Safari und Messenger.
6. Kopiere eine echte Einladung aus WhatsApp oder Telegram in die App. Prüfe Fragment, Identität und Beitritt. Öffne den Link erneut im Messenger und prüfe die Erklärung zum getrennten Speicher.
7. Prüfe mit einer Testidentität den Cache des Service Workers. Nur Build-Dateien und eine kanonische Startseite dürfen enthalten sein. Einladungs-URLs und Relay-Antworten dürfen nie im Cache landen.

## Nachweise

Trage Commits, Geräte, Betriebssystem, Browser, Relay-Host und Ergebnisse ins [Prüfprotokoll](manual-web-test-results.md) ein. Ergänze bei Fehlern bereinigte Konsolenmeldungen und Bildschirmfotos. Vor Freigabe müssen Installation, Speicher, Offline-Neustart, Einladungen, Übertragung, Korrekturen und Wiederherstellung eines leeren Relays auf echten Geräten geprüft werden.
