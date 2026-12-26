# Invite and join

Once the group exists, its creator can give each participant access to the shared history. An invitation gives its recipient permission to claim one participant slot. An open group link can be used by multiple recipients.

## Share an invitation

1. Open your group and find the participant you want to invite.
2. Select **Create invite** next to their name, or select **Create open group invite** to let each recipient choose an eligible free participant.
3. Copy the full targeted link and send it directly to the intended recipient. For a group chat, share a single open group link with the intended group. Each new identity can claim one eligible free place. Generating another open link leaves existing links valid until the creator revokes them.

## Join a group

1. Open the invitation link, or paste it into **Join Group** in your installed app or usual browser.
2. Create or import your identity if prompted. Review the relay address and confirm that you want to connect, then select **Load invite**.
3. Check the participant name. For an open invitation, choose your own name from the available slots.
4. Select **Join Group**. A valid link lets you join immediately, even when the creator is offline. The group shows the existing expenses and balances for your slot.
5. After joining, open the main Fair Money URL or the installed app icon whenever you want to see your groups. You only need the invitation for the first successful join. The confirmation shows the main URL for the current deployment.

Targeted invitations can be claimed once. Open group invitations remain available until revoked, including when new places are added later. A signed group-key rotation revokes previous active links. Create a fresh invitation using the new epoch after rotation. When all eligible places are claimed, recipients can ask the creator to add their place. Keep links within their intended audience. Reopening a link with an identity that already belongs to the group offers to open the existing group. A consumed invitation opened with a different identity explains how to return to the original identity or request a new invitation.

## Install the app

Copy the full invitation before switching apps. Mobile browsers show installation guidance during onboarding, after joining, on the dashboard and in Settings.

- **iPhone and iPad** — Open Fair Money in Safari, tap **Share**, then **Add to Home Screen**. Enable **Open as Web App** if offered. [Apple installation guide](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios)
- **Android** — Tap **Install now** when available, or choose **Install app** or **Add to Home screen** from the browser menu.
- **Desktop** — Use the browser’s own installation controls.

Launch Fair Money from its icon and create or import your identity there. If you already have groups in a browser, export your identity and groups under **Account Transfer** in **Settings** before switching. Import that encrypted file if your groups are missing in the app.

## Embedded-browser behavior

Android can open same-site invitations in Fair Money when the browser installs it as a WebAPK. On iPhone and iPad, a Safari Home Screen web app cannot automatically capture external invitations. A messenger may also open its own browser with separate storage. [PWA link handling](https://web.dev/learn/pwa/os-integration)

If Fair Money detects an embedded browser, select **Copy invite** and open the instructions for Safari or Chrome. **Continue here anyway** dismisses the warning for the current session. A messenger can look like a regular browser, so check the identity shown before joining.

If you see the wrong identity or a welcome screen, copy the complete original link and paste it into **Join Group** where you normally use Fair Money. Include everything after `#`, which contains the invitation key. If automatic copying fails, select the link and copy it manually.

The authenticated CBOR format keeps invitations compact.

The [claim capability lifecycle](../protocol/v3/README.md#claim-capability-lifecycle) defines how single-use and reusable invitations are authorized and how concurrent claims are resolved.

## Lost invite

The creator can use **Replace invite** to revoke active targeted invitations for an unclaimed slot and issue a new one. **Revoke all open invites** explicitly revokes all outstanding open links, including when all places have been claimed. Create a new open group invite if you want to share a new link. Historical expenses and balances continue referencing the same participant ID. If someone loses their identity after joining, they can import a backup of their original identity or request an explicit creator-authorized slot reassignment.

## What happens internally

```mermaid
sequenceDiagram
    actor Creator
    participant CreatorApp
    participant InviteURL as HTTPS join link
    participant Recipient
    participant Client as Browser or PWA
    participant Relay
    Creator->>CreatorApp: Create targeted or generic invite
    CreatorApp->>CreatorApp: Create scoped claim capability
    CreatorApp->>Relay: Publish encrypted issue operation
    CreatorApp-->>InviteURL: Share encrypted invite
    Recipient->>InviteURL: Open from messenger
    InviteURL->>Client: Open web join page
    Client->>Relay: Fetch encrypted group history
    Client->>Client: Decrypt and validate signed capability
    opt Open group invite
        Client-->>Recipient: Show currently unclaimed participant identities
        Recipient->>Client: Choose one participant identity
    end
    Recipient->>Client: Confirm identity and claim
    Client->>Relay: Publish signed claim
    Client->>Client: Enroll device
```

## Rejection conditions

- Invalid signature, missing decryption key, malformed link, or unsupported invite format.
- Revoked, consumed single-use, wrong-group, or wrong-slot capability. A reusable link also requires a free eligible slot. Advisory expiry does not affect deterministic authorization.
- Slot already claimed or disabled.
- Claim secret does not match the signed commitment, or the claimant root signature is invalid.

If the relay lacks required group history, another member with that history must come online. The join screen reports that temporary condition.
