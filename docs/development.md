---
title: Development setup
---

# Development setup

## Run the application locally

Use Node.js 24 LTS (also used by CI and the application containers), npm, and dependencies from the repository root. Node.js 22.12 or newer is supported.

```bash
npm ci
npm run build --workspace=packages/core
```

Start the relay in one terminal and the web client in another.

```bash
npm run dev --workspace=packages/relay
```

```bash
npm --workspace=packages/web run dev -- --host
```

Open `http://localhost:5173`. Vite proxies local relay requests to port 8443. For public use, configure a secure WebSocket endpoint as described in [Self-hosting a relay](relay-self-hosting.md).

The app icon comes from `packages/web/public/euro-lock.svg`. After editing it, run `sh scripts/build-icons.sh` with `rsvg-convert` installed to generate the PNG icons and copy the SVG into the documentation.

The web build reads `FAIR_MONEY_DOMAIN` to generate the absolute HTTPS image URL for messenger previews. Compose passes the public frontend hostname to the web image. For a standalone build, set this environment variable to the hostname, for example `expenses.example.com`. Local builds without a configured hostname use a relative image path.

## Repository structure

| Path | Responsibility |
|---|---|
| `packages/core` | Shared cryptography, protocol, authorization, projections and synchronization |
| `packages/web` | React web client and browser platform adapters |
| `packages/relay` | Self-hostable Hono, WebSocket and SQLite relay |
| `docs` | Documentation source, protocol schemas and interoperability fixtures |
| `website` | Docusaurus configuration and separate documentation build dependencies |

## Quality checks

```bash
npm run lint
npm test
npm run build
git diff --check
```

The relay integration tests require local HTTP and WebSocket access. See the [testing strategy](design/13-testing-strategy.md) and [manual web release checklist](manual-web-test-plan.md) for additional release criteria.

## Branch previews

The homelab checks the repository every five minutes. It publishes only the current head of a successful push and keeps the previous preview while CI is pending or fails. Merging or deleting the branch removes the app, documentation, network and disposable relay volume. A new push after a merge can start a fresh preview.

For `protocol-v3-cutover`, the application uses `https://protocol-v3-cutover-money.betz.coffee/` and the documentation uses `https://protocol-v3-cutover-money.betz.coffee/docs/`. Branch names that cannot be DNS labels use a lowercase slug with a hash suffix. The main documentation is served at `https://money.betz.coffee/docs/`.

The trusted installation workflow copies the files in `scripts/previews/` to the homelab and enables the user timer. Each preview has a private network for the web app and the relay, a separate SQLite volume, and an ingress gateway. The gateway exposes only `/ws/v3` and `/api/v3/health` on the relay. The documentation has its own container. Only the gateway and documentation connect to Traefik's ingress network. The production app and relay use their own deployment.

The existing Cloudflare peer check and rate limits apply to these routes. Each preview uses a single-level hostname and serves both languages below `/docs/`. The origin uses Traefik's DNS challenge. Use disposable identities and groups. Verify the invitation page, relay health, WSS, English and German documentation, and branch cleanup after a merge.

## Build and preview the documentation

The Docusaurus website reads the existing `docs/` Markdown and protocol fixtures directly. Keep each topic in that source directory and add new pages to `website/sidebars.js`.

```bash
npm ci --prefix website
npm run docs:dev
```

English is the default language. Keep the same relative page paths under `website/i18n/de/docusaurus-plugin-content-docs/current/` for German. Use [Docusaurus translation files](https://docusaurus.io/docs/i18n/tutorial) for sidebar, navigation, footer and search labels. Keep the protocol schemas and fixtures in the English source directory as the single reference. Preview the German locale with the following commands.

```bash
npm --prefix website run write-translations -- --locale de
npm --prefix website run start -- --locale de
```

Build both languages and check internal links before publishing.

```bash
npm run docs:build
npm run docs:serve
```


Keep both [changelog](changelog.md) translations in sync. Add user-facing changes under Unreleased and record dated development milestones when integrating a stability-testing candidate. Use links to the commits that introduced historical changes and group related changes by feature or fix. Keep current implementation limitations and target behavior separate.
