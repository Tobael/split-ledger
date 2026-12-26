# Fair Money

[Open Fair Money](https://money.betz.coffee/) · [Documentation](https://money.betz.coffee/docs/) · [Deutsch](https://money.betz.coffee/docs/de/) · [Security](https://money.betz.coffee/docs/security/) · [Changelog](docs/changelog.md)

Share expenses without signing up or handing a server your readable group history. Each member keeps a local copy. Two people can record payments offline at the same time and sync encrypted changes when they reconnect.

Add friends by name before they join. Use the shared relay or host your own. If the relay loses its copy, a member with the complete history can republish the encrypted entries.

## Features

- **Share a group.** Send a personal invitation or a reusable group link. No account or email address is required.
- **Split expenses.** Divide costs equally, by amount, by percentage or by shares. Repeat entries, combine filters and review corrections.
- **Settle up.** Record partial payments, correct mistakes, archive groups and share settlement summaries.
- **Move your data.** Preview Splitwise imports, export CSV and transfer your identity and history using an encrypted backup.
- **Work offline.** Devices keep a local, signed, tamper-evident operation history and exchange encrypted updates through a [self-hostable relay](docs/relay-self-hosting.md).

Keep devices [up to date](https://money.betz.coffee/docs/flows/04-synchronization/). Keep a backup before clearing site data or removing an installation. Independent cryptographic and protocol review remains outstanding.

## Documentation

The [English guide](docs/index.md) and [German translation](website/i18n/de/docusaurus-plugin-content-docs/current/index.md) are published from main alongside the application.

## Quick Start (Development)

To run the project locally for development:

```bash
# 1. Install dependencies
npm ci

# 2. Build core library
npm run build --workspace=packages/core

# 3. Start Relay Server (Port 8443)
npm run dev --workspace=packages/relay

# 4. Start Web Client (Port 5173)
npm --workspace=packages/web run dev -- --host
```

Open `http://localhost:5173` in your browser.

See the [development guide](docs/development.md) for verification commands and previewing the Docusaurus website locally.

## License

Private — All rights reserved.
