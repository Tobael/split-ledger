# Repository instructions

These instructions apply to the entire repository.

## Product direction

- Fair Money must remain a complete web application and an installable progressive web app (PWA) on iOS, Android, and desktop.
- Use the shared React and TypeScript frontend in both browser tabs and standalone installed web apps.
- Prioritize durable IndexedDB storage, request browser persistence, precache the static application for offline launch, and preserve encrypted identity export/import. Installed iOS web apps have their own storage context and can still lose data through user deletion or device loss.
- Keep HTTPS invitations browser-accessible. Preserve the complete link and support copying it into the installed PWA when messenger navigation opens a separate browser context.
- Keep relay servers independently self-hostable and untrusted. They must not receive plaintext group data or private keys.
- Treat relays as disposable rendezvous caches, never as required durable group storage. Local group use must work without a relay.
- On reconnect, members must republish their locally retained encrypted operation set so an empty, replaced, or pruned relay can recover while any sufficiently complete member is online.
- When required history is unavailable, tell the user that another group member with that history needs to come online; do not report the group as corrupt or silently empty.
- Model people as stable participant slots so expenses can include people who have not joined yet.
- Support revocable targeted single-use invitations and reusable open group invitations. A valid claim grants membership directly for either link type. An open link lets each new root identity claim one eligible free participant slot until the link is revoked, including later-created slots. Preserve slot reset epochs and never disclose reusable signing seeds in group history. Treat wall-clock expiry as advisory until a trusted-time protocol exists.
- Preserve the complete invitation URL, including its browser-local decryption-key fragment, throughout onboarding, identity import, and messenger link reception. Keep links compact and diagnose missing keys separately from invalid ciphertext.
- Keep Fair Money's invite routes accessible without Anubis or another interactive challenge that exposes the fragment in an HTTP request. The homelab uses direct Traefik routing with the verified Cloudflare peer and rate limits.
- Use versioned, explicitly authenticated cryptographic formats. The January 1, 2027 protocol v3 cut starts fresh identities and groups. Reject retired protocol v2 formats. Preserve accepted v3 signed histories, participant slots, and device portability during subsequent cryptographic upgrades. Follow `docs/design/15-cryptographic-agility.md` for credential and group-key rotation.
- Remove social recovery and root-key recovery ceremonies. Do not silently remove identity export/import until that separate product decision is made.
- Preserve intentional identity transfer between devices, device enrollment/sharing, device revocation, and identity export/import. These are portability features, not social recovery.
- Delete only group-assisted or threshold recovery ceremonies; do not treat self-owned device transfer as legacy recovery code.
- Represent expense edits as immutable correction operations and deletions as tombstones.
- Use a versioned signed-operation model that explicitly supports offline concurrency.

## Implementation approach

- Consult `docs/design/` for the intended architecture and `docs/changelog.md` for current status.
- Prefer small vertical migrations over a big-bang Rust or protocol rewrite.
- Keep the web build working at every migration step.
- The application has never been deployed to production. Protocol v3 is the compatibility baseline. Reject superseded protocol generations and storage formats. Preserve supported v3 identity transfers and signed histories.
- When replacement code exists, delete the superseded implementation, migration shim, compatibility branch, documentation, and tests when they are no longer part of the supported protocol.
- Do not add data migrations for pre-release development data. A clean local reset is acceptable when formats change.
- Put browser APIs, storage, installation, and link reception behind platform interfaces.
- Validate all untrusted data at network, deep-link, import, and storage boundaries.
- Preserve unrelated source changes in a dirty worktree; this does not mean preserving obsolete runtime formats or compatibility code.
- Run the relevant tests, full lint, production build, and `git diff --check` for completed slices.
- Use actively supported Node.js LTS releases for CI and deployment containers. Run dependency audits and container health checks before pushing a candidate for stability testing.
- Keep application code, infrastructure configuration, and documentation together on `main`. When asked to push a stability-testing candidate, verify the full change set, push to `main`, and monitor CI and the resulting application and documentation deployments.

## Documentation rules

- Treat `docs/design/` as the current intended architecture, not an archive of abandoned proposals.
- Maintain one Docusaurus portal at `https://money.betz.coffee/docs/` from `docs/` and `website/` on `main`. Publish each branch preview at `https://<branch-name>-money.betz.coffee/docs/`; keep documentation commits with the application changes and avoid a separate documentation source branch.
- Keep a continuous reading path through the documentation. Introduce a concrete shared-expense user journey, follow it through architecture, data models, cryptography, validation and synchronization, then explain self-hosting and development. Group detailed specifications, test records and specialized instructions under Reference. Use concise navigation labels and preserve sequential previous/next navigation.
- Maintain `docs/changelog.md` using dated milestones derived from the Git history and actual changes. Record additions, changes, fixes and release status, and link to source commits when available. Do not invent release versions when the repository has no corresponding tags.
- Run `npm run docs:build` after documentation changes and check internal links, reference downloads and the reading order. Keep the existing Markdown files as the source for the portal.
- Update design documents whenever an implementation decision changes them.
- Do not document React Native or Expo as the target platform.
- Do not document social recovery as a supported target feature.
- Never use ASCII-art diagrams, ASCII trees, ASCII timelines, or box-drawing characters.
- Use Mermaid for architecture, sequence, state, flow, dependency, and timeline diagrams.
- Use tables or prose when Mermaid would not improve understanding.
- Keep Mermaid node labels concise and avoid embedding secrets or realistic private keys in examples.
- Mark current implementation limitations separately from target behavior.

## Security language

- Say “signed, tamper-evident operation history,” not “blockchain,” unless consensus semantics are actually implemented.
- Do not claim production-grade security before an external cryptographic and protocol review.
- Never log private keys, claim secrets, invite tokens, decrypted payloads, or full public-key membership maps.
- State clearly that a malicious relay can delay, omit, replay, or reorder ciphertext even when it cannot forge valid operations.
