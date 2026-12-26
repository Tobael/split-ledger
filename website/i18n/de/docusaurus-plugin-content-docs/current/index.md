---
mdx:
  format: mdx
slug: /guide/
title: Dokumentation zu Fair Money
sidebar_label: Einstieg
description: Teile Ausgaben, lerne die Technik kennen oder betreibe und entwickle Fair Money selbst.
---

import useDocusaurusContext from '@docusaurus/useDocusaurusContext';

# Dokumentation zu Fair Money

Mit Fair Money erfasst ihr gemeinsame Ausgaben, teilt Kosten auf und gleicht offene Beträge aus. Das geht auch offline. Jedes Mitglied speichert den signierten Verlauf vor Ort. Manipulationen daran lassen sich erkennen. Die App verschlüsselt Änderungen, bevor sie diese über ein selbst betreibbares Relay austauscht.

<a href={useDocusaurusContext().siteConfig.url}>Fair Money öffnen</a> · [Was ist neu?](changelog.md)

## Ein gemeinsames Wochenende

Ihr fahrt zu dritt weg. Du legst die Gruppe an, trägst beide Freunde ein und bezahlst die Unterkunft. Eine Person tritt sofort bei, die zweite erst später. Beide sehen ihren Anteil. Unterwegs könnt ihr auch ohne Internet Ausgaben erfassen. Sobald eure Geräte wieder online sind, gleichen sie die Einträge ab. Am Ende tragt ihr die Ausgleichszahlungen ein.

1. [Gruppe erstellen](flows/01-group-creation.md) und Teilnehmer hinzufügen.
2. [Einladen und beitreten](flows/02-invitation-join.md) über einen persönlichen Link oder einen Gruppenlink.
3. [Ausgaben und Ausgleich](flows/03-adding-expense.md) erfassen, aufteilen und korrigieren.
4. [Offline arbeiten und synchronisieren](flows/04-synchronization.md), auch wenn ein Teil des Verlaufs fehlt.
5. [Mehrere Geräte nutzen](design/11-multi-device-sync.md) und die eigene Identität mit allen Gruppen übertragen.

## Wie die App funktioniert

Feste Teilnehmer-IDs ermöglichen Ausgaben vor dem Beitritt. Ein unveränderlicher, signierter Verlauf erlaubt gleichzeitige Änderungen. Die Verschlüsselung schützt die Inhalte beim Austausch über das Relay.

Beginne mit den [Entwurfsgrundsätzen](design/00-overview.md). Es folgen Architektur, Datenmodell, Schlüssel, Prüfung, Synchronisation, Relay und Sicherheit. Die [Protokollspezifikation](protocol/v3/README.md) beschreibt die Datenformate und Testvektoren.

## Betrieb und Entwicklung

- [Eigenes Relay betreiben](relay-self-hosting.md), Zugang absichern und Speicher begrenzen.
- [Lokal entwickeln und Tests ausführen](development.md).
- In der Referenz findest du die [Spezifikation](protocol/v3/README.md), Tests, technische Entscheidungen und Anleitungen zur Identitätssicherung.

## Projektstand

Fair Money läuft im Browser und als installierbare PWA unter iOS, Android und auf dem Desktop. Der lokale Verlauf bleibt offline verfügbar. Eine unabhängige Prüfung der Kryptografie und des Protokolls steht noch aus. Sieh dir an, [wie Fair Money eine Ausgabe schützt](security.mdx), oder lies die [Änderungsübersicht](changelog.md).
