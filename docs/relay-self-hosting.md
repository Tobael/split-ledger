# Self-hosting a relay

Fair Money relays are untrusted encrypted mailboxes. An operator can observe group namespaces, ciphertext sizes, timing, IP addresses, and traffic volume, but does not receive group plaintext, group secrets, claim secrets, or identity private keys. A malicious or broken relay can still delay, omit, replay, reorder, or permanently delete ciphertext.

## Requirements

- Docker with Compose v2
- A DNS name for public use
- A TLS-terminating reverse proxy supporting WebSocket upgrades
- Persistent local storage for one SQLite database

Public browser and installed PWA clients should use `wss://`. The reference Compose file binds the relay to loopback so clients cannot bypass the TLS proxy.

## Start the relay

```bash
cp .env.relay.example .env.relay
docker compose --env-file .env.relay -f docker-compose.relay.yml up -d --build
docker compose --env-file .env.relay -f docker-compose.relay.yml ps
curl --fail http://127.0.0.1:8443/api/v3/health
```

The health response confirms that the HTTP process and SQLite database opened. It does not prove that public DNS, TLS, WebSocket forwarding, or a client capability works.

Configure a reverse proxy for the loopback port. For example, Caddy automatically forwards WebSocket upgrades:

```caddyfile
relay.example.org {
    reverse_proxy 127.0.0.1:8443
}
```

The client relay URL is then `wss://relay.example.org/ws/v3`. Test the public health route at `https://relay.example.org/api/v3/health` as well.

## Selecting a relay in the web application

Each browser can choose the relay used when it creates new groups. Open **Settings**, find **Relay server**, enter a secure WebSocket URL such as `wss://relay.example.org/ws/v3`, and save it. This preference is local to that browser.

Changing the preference does not silently move existing groups. Their invites and locally stored group-access records retain the relay selected when the group was created. Relay migration requires an explicit protocol operation so every member converges on the same destination.

Members joining through an invite do not configure its relay manually: the signed invite carries that group's relay URL and opaque access capability. The relay receives ciphertext and cannot derive group plaintext or private keys.

For the reference deployment behind Traefik, ensure the public router has a higher priority than any catch-all or blackhole router and supports WebSocket upgrades. For example:

```yaml
labels:
  - traefik.enable=true
  - traefik.http.routers.fair-money-relay.rule=Host(`relay.example.org`)
  - traefik.http.routers.fair-money-relay.entrypoints=websecure
  - traefik.http.routers.fair-money-relay.priority=100
  - traefik.http.routers.fair-money-relay.tls=true
  - traefik.http.routers.fair-money-relay.service=fair-money-relay
  - traefik.http.services.fair-money-relay.loadbalancer.server.port=8443
  - traefik.docker.network=external_network
```

Traefik forwards WebSocket upgrades without a separate `/ws/v3` router or middleware. Verify both paths after deployment:

```bash
curl --fail https://relay.example.org/api/v3/health
npx wscat -c wss://relay.example.org/ws/v3
```

## Configuration

| Variable | Default | Meaning |
|---|---:|---|
| `RELAY_PORT` | `8443` | Loopback host port in the reference Compose file |
| `RELAY_ADMIN_TOKEN` | disabled | At least 32 characters; enables authenticated storage inspection and namespace blocking |
| `MAX_OPERATION_SIZE_BYTES` | `65536` | Maximum decoded ciphertext bytes in one operation envelope |
| `MAX_OPERATIONS_PER_GROUP` | `1000000` | Stored-operation ceiling for one opaque group namespace |
| `MAX_GROUP_STORAGE_BYTES` | `67108864` | Maximum stored ciphertext bytes in one group namespace |
| `MAX_TOTAL_STORAGE_BYTES` | `1073741824` | Maximum stored ciphertext bytes across the relay |
| `MAX_NAMESPACES` | `10000` | Maximum registered ordinary and disposable namespaces |
| `MAX_WS_MESSAGE_SIZE_BYTES` | `131072` | Maximum raw WebSocket message size before parsing |
| `MAX_NAMESPACE_CREATIONS_PER_IP_PER_MINUTE` | `30` | New opaque namespaces allowed per resolved client IP each minute |
| `MAX_NAMESPACE_CREATIONS_PER_IP_PER_DAY` | `300` | Daily new namespace limit |
| `MAX_READS_PER_IP_PER_MINUTE` | `600` | Read request limit per source |
| `MAX_UPLOAD_BYTES_PER_IP_PER_DAY` | `134217728` | Daily new ciphertext bytes per source |
| `MAX_PUBLISHES_PER_IP_PER_MINUTE` | `3000` | Publish attempts allowed per resolved client IP each minute |
| `MAX_UPLOAD_BYTES_PER_IP_PER_MINUTE` | `16777216` | Decoded publish bytes allowed per resolved client IP each minute |
| `MAX_RATE_LIMIT_SOURCES` | `10000` | Maximum client-IP buckets retained by each in-memory rate limiter |
| `ADMISSION_DIFFICULTY_BITS` | `16` | Proof-of-work difficulty (maximum 20 bits) for establishing a previously unknown namespace; `0` disables admission work |
| `MAX_CONNECTIONS` | `1024` | Total concurrent WebSocket limit; 256 additional TCP connections are reserved for HTTP and handshakes |
| `MAX_CONNECTIONS_PER_IP` | `10` | Concurrent WebSocket limit per resolved client address or IPv6 /64 |
| `TRUST_PROXY` | `false` standalone; `true` homelab | Trust the selected proxy visitor-IP header for connection and protocol limits |
| `TRUST_PROXY_CLIENT_IP_HEADER` | `x-forwarded-for` standalone; `cf-connecting-ip` in homelab Compose | Select the verified visitor-IP source |
| `WS_IDLE_TIMEOUT_MS` | `60000` | Close WebSockets without an authorized request during this interval; initial authorization is limited to 10 seconds, and PING does not extend the deadline |
| `PAGE_SIZE` | `500` | Maximum operations returned by one cursor page |
| `OPERATION_RETENTION_DAYS` | `0` | `0` retains ciphertext indefinitely; a positive value enables permanent hourly pruning |

`TRUST_PROXY=true` is safe only when the relay port is reachable exclusively through a trusted proxy that replaces or sanitizes `X-Forwarded-For`. Keep it false for direct exposure. If multiple proxies are involved, enforce connection limits at the edge instead of trusting an ambiguous forwarded chain.

Capabilities prevent unauthorized access to an existing namespace, but anyone can invent a new UUID and capability. The relay cannot distinguish Fair Money ciphertext from unrelated opaque data. Storage, namespace, and per-IP rate limits bound disk consumption and slow a single source; they do not provide content moderation or stop a distributed attacker. Do not expose a relay as an unrestricted public service until an abuse-resistant namespace-admission mechanism is deployed. Monitor the SQLite database and its filesystem and alert well before the configured total ceiling is reached.

IPv6 visitors share a rate-limit bucket across their /64 prefix. Empty namespaces expire after one day. Rate limits are process-local and reset when the relay restarts. `TRUST_PROXY` determines whether the source is the direct socket address or the configured forwarding header. The homelab deployment uses `CF-Connecting-IP` after the Cloudflare peer check; standalone proxies must replace or sanitize their selected header. If the relay is scaled horizontally, enforce equivalent shared limits at the trusted edge.

New namespaces also require proof of work bound to their UUID and capability. The relay announces its configured difficulty, and the client solves it before retrying registration. Existing namespaces require no repeated proof. This raises the cost of bulk anonymous allocation without introducing relay accounts or a project-operated issuer. It does not stop a well-funded or distributed attacker; keep the storage, rate, and edge limits enabled as independent controls.

## Abuse administration

Administration is absent from the HTTP surface unless `RELAY_ADMIN_TOKEN` contains at least 32 characters. Generate a random value, keep it outside version control, and expose the relay only through TLS. The API never returns ciphertext or capabilities.

The project deployment workflow follows the same whole-file pattern as the homelab deployment: a GitHub Actions secret named `ENV_FILE` contains the complete production `.env`, including both domains, `RELAY_ADMIN_TOKEN`, and the required relay limits. Daily and read limits have configurable defaults. The production environment also requires `SSH_KNOWN_HOSTS`, containing the independently verified Ed25519 SSH host key in OpenSSH known_hosts format with the alias `fair-money-production`. The workflow uses this alias even when the runner connects through a WireGuard address. The workflow writes it with owner-only permissions, rejects incomplete configuration, validates it through `docker compose config`, and verifies the authenticated metadata endpoint after deployment. Independent operators may leave administration disabled or inject the token through their own secret manager.

Inspect aggregate usage and the largest opaque namespaces:

```bash
printf 'header = "Authorization: Bearer %s"\n' "$RELAY_ADMIN_TOKEN" \
  | curl --fail --config - 'https://relay.example.org/api/v3/admin/storage?limit=25'
```

Block and permanently remove one opaque namespace and all ciphertext currently stored under it:

```bash
GROUP_ID=00000000-0000-4000-8000-000000000000
printf 'header = "Authorization: Bearer %s"\n' "$RELAY_ADMIN_TOKEN" \
  | curl --fail --request DELETE --config - "https://relay.example.org/api/v3/admin/namespaces/$GROUP_ID"
```

Blocking is local to this relay and cannot identify a person or determine whether the content was actually abusive. Clients retaining the group can continue using it locally or move to another relay, but cannot recreate that namespace on the blocking relay. Rotate the admin token immediately if it is disclosed.

Automatic pruning is disabled by default. Members republish retained encrypted operations on reconnect. If the relay has pruned required history, a member who still has that history must come online.

## Backup

Stop the relay before copying SQLite so the database and any write-ahead-log state form one consistent snapshot:

```bash
docker compose --env-file .env.relay -f docker-compose.relay.yml stop relay
mkdir -p relay-backup
docker cp "$(docker compose --env-file .env.relay -f docker-compose.relay.yml ps -q relay):/app/data/." relay-backup/
docker compose --env-file .env.relay -f docker-compose.relay.yml start relay
```

Encrypt backups and apply access controls. Relay data is ciphertext, but metadata and capability-protected group namespaces remain sensitive. Test restoration periodically on a separate host.

## Restore

Restoration replaces the current relay database. Keep the relay stopped throughout the operation:

```bash
docker compose --env-file .env.relay -f docker-compose.relay.yml stop relay
docker compose --env-file .env.relay -f docker-compose.relay.yml run --rm --no-deps --entrypoint sh relay -c 'rm -f /app/data/relay-v3.db /app/data/relay-v3.db-shm /app/data/relay-v3.db-wal'
docker cp relay-backup/. "$(docker compose --env-file .env.relay -f docker-compose.relay.yml ps -q relay):/app/data/"
docker compose --env-file .env.relay -f docker-compose.relay.yml start relay
curl --fail http://127.0.0.1:8443/api/v3/health
```

Clients cryptographically validate downloaded operations after a restore. A restored relay may temporarily omit operations published after the snapshot.

## Upgrade

```bash
git pull --ff-only
docker compose --env-file .env.relay -f docker-compose.relay.yml build --pull relay
docker compose --env-file .env.relay -f docker-compose.relay.yml up -d relay
docker compose --env-file .env.relay -f docker-compose.relay.yml ps
curl --fail http://127.0.0.1:8443/api/v3/health
```

Read release notes before upgrading. The relay uses `relay-v3.db`.

## Operational boundaries

- Run one relay process per SQLite volume. Do not mount the same database into multiple containers.
- Monitor disk space, restart count, health failures, connection count, and database growth.
- Put additional request-rate and bandwidth limits at the reverse proxy. The relay also enforces process-local namespace, publish-count, and upload-byte limits per resolved client IP.
- Do not log query strings, WebSocket payloads, invite URLs, capabilities, or decrypted client data.
- Losing the relay database loses only the server's ciphertext copy. Any member retaining the required local history can republish it; clients missing history must explain that such a member needs to come online.


### Container permissions

The relay runs as UID/GID 1000 and the web process runs as UID 101. Set ownership of the relay bind directory to UID/GID 1000 before starting the service. The reference deployment mounts `/docker-compose-services/fair-money-data` at `/app/data`. Named volumes initialized from the relay image inherit the required ownership.


The web container sends CSP, HSTS, nosniff and no-referrer headers on all application paths. The external reverse proxy must preserve them or apply equivalent policies. The dedicated Fair Money Traefik middleware now delivers CSP, no-referrer, nosniff and a one-year origin HSTS policy. Cloudflare still overrides the public HSTS header with max-age=0; correcting this requires a host-specific edge configuration. Invitations require a direct HTTPS route without interactive challenges.
