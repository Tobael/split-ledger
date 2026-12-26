# Bedrohungsmodell

Der Schutz hängt von den Schlüsseln der Mitglieder, der Integrität ihrer Geräte und der Möglichkeit zum Datenaustausch ab. Ein böswilliges Relay kann verschlüsselte Daten verzögern, weglassen, wiederholen oder umsortieren, auch wenn es keine gültigen Vorgänge fälschen kann.

## Schutzgüter

- Beschreibungen, Beträge, Teilnehmer und Verlauf der Ausgaben.
- Private Identitäts- und Geräteschlüssel, Gruppenschlüssel und Einladungsgeheimnisse.
- Unversehrtheit und eindeutige Auswertung gültiger Vorgänge.
- Ausreichende Verfügbarkeit für den Abgleich.

## Angreifer

| Angreifer | Möglichkeiten |
|---|---|
| Böswilliges Relay | Metadaten beobachten und verschlüsselte Nachrichten zurückhalten, ändern, wiederholen, umsortieren oder löschen |
| Netzwerkangreifer | Ungeschützten Verkehr lesen oder verändern |
| Böswilliges Mitglied | Erlaubte Vorgänge erzeugen, Geheimnisse teilen oder Konflikte provozieren |
| Dieb eines Links | Einen zulässigen Platz vor Verbrauch oder bekanntem Widerruf übernehmen |
| Kompromittiertes Gerät | Lokale Geheimnisse lesen und als Gerät handeln |
| Angreifer auf Ressourcen | Verbindungen, Bereiche oder übergroße Nachrichten erzeugen |
| Missbrauch als Speicher | Fremde Inhalte ablegen, die das Relay nicht klassifizieren kann |

## Schutzziele und Grenzen

Ohne Gruppenschlüssel bleiben Inhalte auf dem Relay verschlüsselt. Clients lehnen ungültige Signaturen und unberechtigte Vorgänge ab. Änderungen am akzeptierten Verlauf sind erkennbar. Persönliche Einladungen gelten nur für die vorgesehene Gruppe und den vorgesehenen Platz. Ehrliche Clients mit gleichen gültigen Vorgängen erreichen denselben Zustand.

- Bei Zensur oder Löschung muss ein Mitglied die fehlenden Daten über ein erreichbares, kooperierendes Relay erneut senden.
- Zeiten, Datenmengen, Relay und Aktivitätsmuster können sichtbar sein.
- Ein entsperrtes gestohlenes Gerät kann bis zum bekannten Widerruf handeln. Auch ein Einladungsgeheimnis kann vor Gebrauch gestohlen werden. Wer den vollständigen Link hat, kann einen zulässigen Platz übernehmen, solange der Link gültig ist.
- Bei einem Ausschluss rotiert der Gruppenschlüssel nach Veröffentlichung der erforderlichen Geräteschlüssel. Verschlüsselte Daten früherer Epochen bleiben mit ihrem jeweiligen Epochenschlüssel lesbar.
- Alle Identitäten nutzen ML-DSA-65. Identitätsweiter Schlüsselwechsel bleibt eine geplante Erweiterung.
- Browserspeicher bietet nicht dieselbe garantierte Isolation wie ein geschützter Betriebssystemspeicher. Eine externe Sicherheitsprüfung steht aus.
- Gültige Nachrichtenformate beweisen keine Herkunft aus Fair Money. Ein öffentliches Relay muss mit beliebigen verschlüsselten Uploads rechnen.

## Gegenmaßnahmen

TLS, verschlüsselte Nutzdaten, begrenzte Rechte, strikte Schemata, Kontingente, dauerhafte lokale Speicherung, erneutes Senden bei Verbindung, Hinweise bei fehlenden Verläufen, Gerätewiderruf, persönliche Einmal-Links und widerrufbare offene Links mit gebundenem Nachweis ergänzen sich. Dazu kommen sparsame Protokollierung, Prüfung der Abhängigkeiten sowie Negativ- und Eigenschaftstests.

Auch Kontingente können erschöpft werden. Das Relay kombiniert Limits je Quelle mit Arbeitsnachweisen für neue Bereiche. Autorisierte Betreiber können Nutzungsmetadaten prüfen und Bereiche sperren. Gegen verteilte Überlastung bleiben vorgeschaltete Limits und Speicherplatzalarme erforderlich.
