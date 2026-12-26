# Identity and key-management UX

Users interact with identities, devices, and participant slots. Raw keys remain an advanced diagnostic detail.

## First run

```mermaid
flowchart TD
    Start[Open Fair Money] --> Existing{Identity available?}
    Existing -->|yes| Dashboard[Open dashboard]
    Existing -->|no| Name[Choose display name]
    Name --> Generate[Generate identity and device]
    Generate --> Store[Persist with platform adapter]
    Store --> Dashboard
```

The web client persists identities in IndexedDB and requests persistent storage. Install Fair Money to the Home Screen on iOS before creating or importing an identity there. Installed PWA and embedded-browser contexts may have separate storage. Settings report the browser’s storage persistence decision and explain encrypted backups.

## Invite opened

The current join screen shows the targeted participant name or lets the recipient select an unclaimed slot. It requires explicit confirmation and reports a missing fragment key or unavailable group history. Showing relay operator details and advisory expiry is target work.

On mobile devices, onboarding recommends installing before creating an identity and allows copying the complete invitation directly. The join screen identifies the current local identity and allows the user to copy the complete link or import an existing encrypted identity. The post-join confirmation and dashboard display the deployment’s main URL, explain that the invitation is needed for the initial claim, and promote opening the installed app thereafter. The installation UI requests the browser’s native installation dialog when available and provides manual instructions otherwise. Already-consumed links instruct the recipient to return to their original identity or request a fresh invitation.

## Devices

Users can inspect and revoke devices and enroll new devices through password-encrypted identity transfer. Device enrollment requires both the owning root identity signature and a device possession signature. Revocation is an operation and takes effect for peers that receive it. All devices use ML-DSA-65 and an independent ML-KEM-768 credential.

A QR device handoff must never embed the complete identity-transfer package. The package grows with group access material and exposes root and group secrets to cameras and screenshots. A future QR flow must contain only a compact, single-use locator and decryption key for a short-lived, end-to-end encrypted relay handoff. Until that flow exists, password-encrypted file export/import is the supported transfer path.

## Identity loss

There is no social recovery flow. The UX distinguishes:

- Transfer to another owned device.
- Password-encrypted identity export and import.
- Creator-authorized participant-slot reassignment, which creates a new identity binding and does not recover the old key.

Slot reassignment must be visibly auditable and warn that control is being transferred.

## Secret presentation

- Never display private keys during normal use.
- Never put private keys into ordinary QR invitations.
- Require re-authentication where the platform supports it before exporting secrets.
- Avoid screenshots, clipboard use, analytics, and logs around secrets.
