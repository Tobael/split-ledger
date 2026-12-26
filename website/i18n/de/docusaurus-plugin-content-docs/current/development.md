---
title: Lokale Entwicklung
---

# Lokale Entwicklung

## App starten

Nutze wie CI und Container Node.js 24 LTS und npm. Unterstützt wird Node.js ab 22.12. Führe die Befehle im Hauptverzeichnis aus.

```bash
npm ci
npm run build --workspace=packages/core
```

Starte das Relay in einem Terminal und den Webclient in einem zweiten.

```bash
npm run dev --workspace=packages/relay
```

```bash
npm --workspace=packages/web run dev -- --host
```

Öffne `http://localhost:5173`. Vite leitet lokale Relay-Anfragen an Port 8443 weiter. Für öffentliche Instanzen brauchst du eine [sichere WebSocket-Adresse](relay-self-hosting.md).

Das App-Symbol stammt aus `packages/web/public/euro-lock.svg`. Nach Änderungen erzeugt `sh scripts/build-icons.sh` mit `rsvg-convert` die PNG-Dateien und kopiert das SVG für die Dokumentation.

Der Webbuild erzeugt aus `FAIR_MONEY_DOMAIN` die absolute HTTPS-Bildadresse für Messenger. Compose übergibt den öffentlichen Frontend-Hostnamen. Bei einem separaten Build setze die Variable etwa auf `expenses.example.com`. Ohne Angabe verwendet der lokale Build einen relativen Bildpfad.

## Verzeichnisse

| Pfad | Inhalt |
|---|---|
| `packages/core` | Kryptografie, Protokoll, Berechtigungen, Projektionen und Abgleich |
| `packages/web` | React-Client und Browseradapter |
| `packages/relay` | Selbst betreibbares Relay mit Hono, WebSockets und SQLite |
| `docs` | Englische Dokumentation, Schemata und Testvektoren |
| `website` | Docusaurus, Übersetzungen und eigene Build-Abhängigkeiten |

## Qualitätsprüfungen

```bash
npm run lint
npm test
npm run build
git diff --check
```

Relay-Integrationstests benötigen lokale HTTP- und WebSocket-Verbindungen. Weitere Kriterien stehen in der [Teststrategie](design/13-testing-strategy.md) und im [manuellen Prüfplan](manual-web-test-plan.md).

## Testumgebungen für Branches

Das Homelab prüft das Repository alle fünf Minuten. Es veröffentlicht den aktuellen Stand nach erfolgreicher Push-CI. Bei laufender oder fehlgeschlagener CI bleibt die bisherige Version verfügbar. Beim Merge oder Löschen entfernt der Dienst Web-App, Dokumentation, Netzwerk und Relay-Volume. Ein neuer Push nach dem Merge kann eine neue Testumgebung starten.

Für `protocol-v3-cutover` läuft die App unter `https://protocol-v3-cutover-money.betz.coffee/` und die Dokumentation unter `https://protocol-v3-cutover-money.betz.coffee/docs/`. Ungültige DNS-Namen erhalten eine Kurzform mit Hash. Die Dokumentation von `main` liegt unter `https://money.betz.coffee/docs/`.

Der Installationsworkflow kopiert die Dateien aus `scripts/previews/` auf das Homelab und aktiviert den Timer. Jede Testumgebung hat ein privates Netzwerk für Web-App und Relay, ein eigenes SQLite-Volume und ein Gateway. Nur `/ws/v3` und `/api/v3/health` erreichen das Relay. Gateway und Dokumentationscontainer nutzen das Eingangsnetz von Traefik. Die Produktion hat eine eigene Bereitstellung.

Die Cloudflare-Prüfung und die bestehenden Ratenlimits gelten auch hier. Die App und beide Sprachversionen der Dokumentation unter `/docs/` nutzen denselben Hostnamen. Traefik nutzt am Ursprungsserver die DNS-Challenge. Verwende Testidentitäten und prüfe Einladungen, Relay, WSS, beide Sprachen und die Bereinigung nach einem Merge.

## Dokumentation bauen und prüfen

Docusaurus liest die Markdown-Dateien und Testvektoren aus `docs/`. Ergänze Seiten in `website/sidebars.js`.

```bash
npm ci --prefix website
npm run docs:dev
```

Englisch ist die Standardsprache. Lege deutsche Seiten mit identischen relativen Pfaden unter `website/i18n/de/docusaurus-plugin-content-docs/current/` ab. Verwende [Docusaurus-Übersetzungsdateien](https://docusaurus.io/docs/i18n/tutorial) für Navigation, Seitenleiste, Fußzeile und Suche. Schemata und Testvektoren bleiben zentral in `docs/`. Die folgenden Befehle aktualisieren die Sprachdateien und starten die deutsche Vorschau.

```bash
npm --prefix website run write-translations -- --locale de
npm --prefix website run start -- --locale de
```

Baue beide Sprachen und prüfe vor der Veröffentlichung die internen Verweise.

```bash
npm run docs:build
npm run docs:serve
```


Halte beide Sprachfassungen der Änderungsübersicht auf demselben Stand. Dokumentiere sichtbare Änderungen unter [Noch nicht veröffentlicht](changelog.md). Halte Meilensteine mit Datum und Commit-Links fest. Gruppiere Änderungen nach Funktion oder Fehlerbehebung und trenne heutige Grenzen von Zielen.
