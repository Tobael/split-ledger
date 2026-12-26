# Work offline and sync

After the group history has reached your device, you can continue recording expenses when connectivity drops, for example while traveling. Changes are saved locally. When connections return, Fair Money exchanges the retained history with other members through the relay.

## What to do when a connection fails

| Situation | What to do |
|---|---|
| You're offline or the relay is unavailable | Continue using groups whose history is stored on your device. Fair Money retries the updates when connectivity returns. |
| Another device has yet to show an expense | Bring both devices online and allow synchronization to finish. |
| A group is waiting for history | Ask a member who has the missing history to come online. Fair Money can then retrieve it. |
| The relay has lost its copy or been replaced | A connected member with a sufficiently complete local history can republish the encrypted operations. |

## Update the app

The app checks for updates at launch, on return to the foreground, on reconnect and every 15 minutes while visible. Once the download is complete the app reloads automatically. If you have clicked or typed on the page, the update waits until you navigate away. Save your draft before leaving.

Settings and the footer show the version and build ID. If an older version remains visible, reopen the app online. If necessary choose **Force reload** in Settings. If the button is missing, open [the update page](https://money.betz.coffee/reload.html) in the same browser. For an installed PWA with separate storage, close all app windows and reopen it online. Keep site data intact. A failed download leaves the previous offline copy available.

## What happens internally

```mermaid
sequenceDiagram
    participant A as Client A
    participant Relay
    participant B as Client B
    A->>A: Create and persist signed operation offline
    A->>Relay: Reconnect and republish retained encrypted operations
    B->>Relay: Fetch encrypted operation pages on sync
    B->>B: Decrypt, validate schema, signature, parents, and authority
    B->>Relay: Republish retained encrypted operations
    B->>Relay: Read barrier and verify publication
    B->>B: Merge operation set and rebuild projection
```

Clients exchange operation sets. Concurrent branches are normal. Relay delivery order is untrusted and duplicate publication is harmless. See the [synchronization protocol](../design/05-sync-protocol.md) for the full exchange and convergence rules.

## Failure behavior

- Unavailable relay: retain local operations and retry during later synchronization rounds.
- Missing parents: defer acceptance of incomplete history while continuing to republish retained operations.
- Invalid ciphertext or signature: reject without changing state.
- Unsupported protocol: reject the affected operation set or invitation. Unknown invitation formats display an upgrade-required message.
- Relay omission: another relay or peer backup may restore availability, but the protocol cannot force a malicious relay to serve data.
- Empty or replaced relay: an online member republishes its retained operation set.
- Required history unavailable: keep known local state and show that another member with the missing history needs to come online.

The relay is not required for viewing or changing an already-local group. It is a temporary rendezvous point when independently stored device histories need to exchange operations.
