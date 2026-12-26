# Traefik absichern

Im Homelab leitet der Traefik-Dateianbieter HTTPS-Anfragen für `money.betz.coffee` im gemeinsamen Docker-Netz direkt an den Container `fair-money-web` weiter. Die zentrale Route erlaubt `traefik.enable=false` am Webcontainer. Die Middleware `public-browser` prüft die Cloudflare-Gegenstelle, begrenzt Anfragen anhand von `CF-Connecting-IP` und setzt die gemeinsamen Sicherheitsheader. Der Einstiegspunkt `websecure` ergänzt den globalen Noindex-Header.

Der eigene Relay-Hostname nutzt `public-api` mit Cloudflare-Prüfung und Protokolllimits. WebSockets, Installationsmetadaten, Service Worker und Einladungen sind ohne interaktive Prüfung erreichbar.

## Fragment der Einladung

Der Pfad enthält verschlüsselte Daten. Der Schlüssel steht im lokalen URL-Fragment. Frontend und Einrichtung müssen diese Trennung bewahren. Keine vorgeschaltete Prüfung darf das Fragment in einer HTTP-Anfrage mitsenden.

Prüfe einen synthetischen Einladungspfad mit einem harmlosen Fragment. Die App muss direkt laden. Die Markierung muss in der endgültigen Browser-URL erhalten bleiben und in HTTP-Pfad und Abfrage fehlen. Direkte Anfragen außerhalb der geprüften Proxy-Verbindung müssen abgewiesen werden.

## Sicherheitsheader

Webcontainer und eigene Traefik-Middleware setzen CSP, HSTS, no-referrer und nosniff. Prüfe diese Header sowie die Sperre gegen Einbetten auf der öffentlichen Einladungsroute. Cloudflare liefert derzeit HSTS mit max-age=0 trotz der einjährigen Traefik-Richtlinie. Die Korrektur erfordert eine hostbezogene Edge-Regel.

Stimme die Traefik-Richtlinie mit `nginx-security-headers.conf` ab. Entferne `ws://[::1]:*` aus `connect-src`, da Browser die IPv6-Adresse in eckigen Klammern ablehnen. Behalte `script-src 'self'` bei.
