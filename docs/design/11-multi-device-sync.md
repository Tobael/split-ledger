# Use multiple devices

If you started the trip on your phone, you can continue with the same identity and groups on another browser or device. Your participant slot and existing balances follow the identity.

## Transfer your identity and groups

1. On the device that has your groups, open **Settings** and select **Export identity and groups**.
2. Set a password and save the encrypted identity file. Transfer it securely to your other device.
3. On the receiving device, choose the identity import option during onboarding or in **Settings**. Select the file and enter its password.
4. Open your groups. The receiving device creates its own device key and can use the transferred history offline. Later group updates and newly joined groups synchronize when both the directory and group relays are reachable.

Import replaces the receiving browser's existing identity and local groups. Keep the encrypted file and its password somewhere you can access if your device is lost.

## How device identity works

One person may authorize multiple device keys under one root identity. Participant slots bind to the root identity, while ordinary operations are signed by authorized devices.

```mermaid
flowchart TD
    Root[Root identity]
    Root --> Phone[Phone device]
    Root --> Browser[Web device]
    Root --> Desktop[Desktop device]
    Phone --> Group[Claimed participant slot]
    Browser --> Group
    Desktop --> Group
```

## Current file transfer

Password-encrypted file transfer copies the root identity, per-group relay capabilities and encryption secrets, and each group's complete locally retained signed operation history. The app imports this complete snapshot directly. See [identity backup and restore](../identity-backup.md).

Import validates the root key pair, device ownership, all operation signatures and authorization, group IDs, participant ownership, directory records, and access schemas before replacing local data. Identity, device, group histories, access, and directory records are replaced in one IndexedDB transaction. The receiving session creates a fresh device key and signs its authorization locally with the transferred root. Groups are visible and editable without a relay; the source session remains usable. Reconnect synchronization exchanges both sessions' encrypted operation sets, including device authorization and revocation.

Group enumeration includes access-only records so missing history can be retried. A new export fails if required owned-group history or access is missing instead of silently exporting fewer groups. Unclaimed invitation previews are excluded from identity exports.

Current limitations:

- The offline file is a snapshot; subsequent discovery and updates require connectivity to the identity directory relay and the relevant group relay. When history is missing, another sufficiently complete member must come online.
- Import replaces the receiving session's identity and local groups. Export a current backup from the receiving device first.
- Root keys are copied by this portability flow. Device-key revocation does not revoke possession of an exported root key or erase downloaded history and secrets. A hostile root-key holder can authorize another device; stronger root-isolated enrollment remains target work.

## Automatic discovery and device registry

Each identity owns a randomly generated, capability-protected relay namespace and an independent encryption secret. Its access material is persisted with the identity and included in the encrypted transfer. It is not a participant group and never appears in the dashboard. The selected relay at identity creation hosts this directory; changing the relay preference affects new product groups, while enrolled devices retain their shared directory endpoint.

The directory is an append-only set of domain-separated, root-signed records:

| Record | Purpose |
|---|---|
| `GroupShared` | Group access, encryption material, and advisory group name for an owned claimed slot |
| `DeviceRegistered` | Device public key and advisory name |
| `DeviceRevoked` | Permanent identity-wide device-key revocation |

All records are encrypted before publication. Record IDs hash their canonical signed body and bind it to the identity and directory namespace. Import and network reads verify the root signature, hash, namespace, schemas, and conflicting group access before persistence. Duplicate records are idempotent; revocation wins over device registration regardless of arrival order. These records use the existing opaque relay envelope API without exposing plaintext membership or keys to the relay.

On startup, reconnect, return to the foreground, and the periodic sync interval, the client:

1. Registers its device and advertises locally retained owned groups.
2. Fetches, validates, merges, and republishes the retained directory record set.
3. Stores newly discovered group access unless the group was explicitly deleted locally or the current device is revoked.
4. Synchronizes known groups independently, validates their history, and authorizes the current fresh device only when its root still owns an active slot and its device key has not been revoked.
5. Materializes identity-wide revocations as owner-signed group revocations, including groups that were unknown when the owner clicked Revoke.
6. Refreshes group and device UI from durable state, including named groups awaiting history.

Local commands also request synchronization, with a follow-up round when another command arrives during an existing round. A failed directory relay does not block synchronization or offline use of already known groups. Future groups appear automatically after successful directory and group synchronization; another file transfer is unnecessary.

Explicit local group deletion records a local suppression marker. Directory republication cannot resurrect the deleted group on that device. Other devices retain the group. Importing a fresh identity snapshot clears local suppression markers.

## Anti-entropy and lifecycle

Synchronization fetches and merges remote records, republishes every retained local operation, and performs a second read before disconnecting. Missing parents do not skip publication; one complete member can therefore heal a pruned or empty relay. The second read validates responses and detects relay publication errors or dropped writes instead of treating a WebSocket send as confirmed storage. A malicious relay can still delay, omit, replay, or reorder ciphertext even when it cannot forge valid operations.

Handshake and request deadlines bound unavailable relays. Connection closure rejects pending work; disconnected writes fail; pagination must advance. Import, identity deletion, and local group deletion wait for in-flight synchronization before replacing or removing state, preventing old responses from repopulating deleted data.

## Target enrollment

```mermaid
sequenceDiagram
    participant New as New device
    participant Existing as Existing device
    participant Relay
    New->>New: Generate device key
    New-->>Existing: Present short-lived enrollment request
    Existing->>Existing: Verify and authorize device key
    Existing->>Relay: Publish encrypted authorization
    New->>Relay: Sync and verify authorization
```

Enrollment tokens are short-lived, single-use, and scoped to one identity. They are not participant invitations.

## Revocation

Revocation prevents future operations by that device according to causal authorization rules. Normal group administration and revocation in the web client use the current device key, so a revoked session cannot bypass the revocation by signing ordinary administrative actions with the root key. A revoked key is never automatically reauthorized by background synchronization. Identity-wide revocations are saved in the local directory and retried through reconnect synchronization when the relay is unavailable. The application blocks further normal commands and automatic discovery/enrollment by that device after learning the revocation. It cannot erase operations validly signed before revocation, and an offline peer cannot know about revocation until synchronization.

## Platform behavior

- Web devices store identity material through the web adapter and may be lost when site data is cleared.
- Installed PWAs store private material in their own browser-managed context and request persistent storage.
- Device names and last-seen information are advisory metadata, not authorization proof.
- No device is automatically trusted because it shares a display name.
