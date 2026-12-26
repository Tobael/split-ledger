# Traefik security

The homelab Traefik file provider routes HTTPS requests for
`money.betz.coffee` directly to the container `fair-money-web` on port 80 on the shared Docker
network. The browser container has `traefik.enable=false` because the route
is managed centrally. Dedicated middlewares verify the Cloudflare peer, rate-limit requests using `CF-Connecting-IP`, and apply Fair Money-specific security headers. The websecure entry point applies the global noindex header.

The separate relay hostname uses the Cloudflare-verified `public-api`
middleware and protocol limits. WebSocket connections, installation metadata, the service worker and
invitation routes remain accessible without an interactive challenge.

## Invitation fragment handling

The invitation URL contains encrypted data in the path and its decryption key
in the browser-local fragment. The static web frontend and onboarding flow
must preserve this boundary. Load invitation URLs directly without any
challenge that puts the fragment into an HTTP request.

Verify with a synthetic invite path and a harmless fragment. The web application must load directly, and the marker must remain in the final URL while absent from HTTP paths and queries. Direct requests that bypass the verified proxy must be rejected.

## Security header verification

The web container emits CSP, HSTS, no-referrer and nosniff for every application path. Traefik applies a dedicated matching header policy. Confirm the public invitation route includes these headers and denies framing. Cloudflare currently returns HSTS max-age=0 despite Traefik’s one-year HSTS policy. Correcting this requires a host-specific edge rule. The DNS challenge token cannot edit that policy.

Keep the Traefik policy in sync with `nginx-security-headers.conf`. Remove `ws://[::1]:*` from `connect-src` because browsers reject the bracketed IPv6 host. Keep `script-src 'self'`.
