# Manual web release test plan

Run this checklist on the deployed HTTPS web application for both browser and installed PWA contexts. Use two unrelated browser profiles or physical devices so IndexedDB and identities are genuinely isolated.

## Deployment smoke test

1. Open the web domain and confirm onboarding loads without console errors.
2. Open `https://<relay-domain>/api/v3/health` and confirm HTTP 200 and a healthy response.
3. Confirm an unauthenticated request to `/api/v3/admin/storage` returns `401` in the project deployment, then authenticate with the operator token and confirm the response contains only counts, byte totals, timestamps, and opaque namespace IDs.
4. Confirm the browser connects to `wss://<relay-domain>/ws/v3`, not the web domain.
5. Reload after creating an identity and confirm the identity survives.

## Targeted invitation

1. On device A, create a group and add named, unclaimed participants.
2. Create a targeted invite for one participant and open it on device B.
3. Take A offline after the relay receives the invitation. On B, verify that only the designated slot appears. Select **Join Group** once and check that the group opens, the device is enrolled and the home page lists the group.
4. Reopen the same link in an isolated profile and confirm replay is rejected.
5. Replace an unclaimed participant's invite and confirm the old link fails while the replacement succeeds.
6. Confirm targeted invites use the authenticated `9.` prefix before a group key rotation and `10.` afterward. Verify invalid or unsupported formats cannot join.

## Open group invitation

1. Create at least two unclaimed participants and generate one open group invite. Confirm the authenticated prefix is `9.` for the initial epoch or `10.` for a rotated epoch. Share the same full URL through WhatsApp with two separate identities.
2. Open the link on B. Claim one free slot while A is offline. Confirm that the group opens and the other slot stays free.
3. Use the same link on C to claim the other slot. Bring A online and verify that both participants appear. Reopen the link on B and verify that it opens the existing group.
4. Open the link as a third identity when the group is full. Verify the message about missing slots. Add a participant and claim the new slot with the same link.
5. Claim different slots concurrently on two devices. Verify convergence. Repeat with the same slot and verify that one identity wins and the other can choose a remaining slot.
6. Reset a claimed participant and confirm the old link cannot claim that reset place. Issue a new invite and verify reassignment preserves the participant history.
7. Select Revoke all open invites even while the group is full. Add a new place and confirm the old open links are rejected as revoked.

## Expenses and corrections

1. Create an expense including both claimed and unclaimed participants.
2. Switch to custom distribution and exclude one participant.
3. Confirm the amount redistributes across the remaining participants and every included share remains editable.
4. Save, reopen the expense for editing, and confirm all stored shares are prefilled.
5. Correct the description, amount, payer, and shares; confirm both devices converge.
6. Remove the expense and confirm it disappears through a void operation rather than history deletion.

## Settlements

1. Split a €20 expense equally between two people. Verify on both devices that only the payer can record the €10 settlement.
2. Try €10.01 and confirm submission is disabled. Record €3.25 and check the €6.75 remainder on both devices.
3. Archive the group on A. Reload and verify the total stays unchanged and the group stays in the main list on B.
4. Restore the group on A, pay the remainder and verify a zero balance and two history entries.
5. In a separate test group, record payments offline on two devices of the same payer in the same currency. After sync both entries must remain and be marked as parallel. Sequential payments should have no warning.

## Expenses and exchange

1. Split KWD 1.001 at 25 and 75 percent. Expect 0.250 and 0.751. Repeat the expense, verify the date and try shares of 2 to 1. Use whole units for JPY.
2. Filter by person, date, currency and category. Correct then remove an expense. Check the original, correction, tombstone and totals after restart.
3. Import a test file containing a duplicate and an unbalanced row. Verify mapping, cancellation, reimport and synchronization to another device. Compare CSV with the statement preview.
4. Void a duplicate test payment as its original payer. Verify the balance on the second device. Reopen a disabled slot as creator and verify only a newly issued invitation works.
5. Open two windows using the same test profile and deploy an updated compatible v3 build. Check identity, group and preferences. Verify an automatic update in the untouched window including the URL fragment. Verify an open draft in the other window survives until navigation. Check manual refresh in Settings and the next offline launch.

## Disposable relay behavior

1. Keep a complete group on device A, then stop or empty the relay database in a test deployment.
2. Open device B first and confirm it says that another group member must come online.
3. Bring A online and wait for synchronization.
4. Confirm A republishes its retained operation set and B recovers without a server backup.
5. Stop the relay and confirm existing local groups, expenses, and balances remain usable.

## Identity and device transfer

1. Export the password-encrypted identity-transfer file from device A; confirm no full identity package is offered as a QR code.
2. Disconnect the relay and import it into a clean device B profile. Confirm all transferred groups and expenses appear immediately, and B has a distinct device public key.
3. Add and correct expenses on both A and B offline. Reconnect the relay, wait for synchronization, and confirm both sessions converge after reload.
4. Use a separate pair of test profiles for steps 4 and 5 so the original devices can continue with step 6. Disconnect the relay on A and revoke B. Confirm the revocation is saved without reporting a relay failure. Reconnect both devices and wait for synchronization.
5. Confirm B displays its revoked status and can no longer edit expenses or administer the transferred groups. Confirm A remains usable and historical operations attributed to B remain visible.
6. Create a new group on A after exporting and another group on B. Without another export, synchronize both sessions and confirm both groups appear and are editable on each device. Repeat with a group joined through an invitation.
7. Delete a group locally on B, reload and synchronize. Confirm it stays removed on B while A retains it. Temporarily remove a group root from a test relay and verify the waiting-for-history message; bring a complete member online and verify recovery without another export.
8. Import a malformed snapshot and confirm the existing identity, devices, directory, and group data are preserved. Use a complete authenticated backup with group history.
9. Create a fresh identity and confirm root and device use ML-DSA-65 and the device has an independent ML-KEM-768 credential. Verify an unsupported backup format is rejected without replacing local data.
10. Verify an invitation with an unsupported format is rejected and a supported invitation allows immediate entry. Navigation must preserve the complete fragment.

## Group key rotation

1. Create a group with three confirmed members and synchronize their devices.
2. Remove a member as creator. Verify that new financial operations from the affected authority outside the signed cutoff have no effect.
3. Once the remaining members have published eligible device credentials, verify that the group advances to the new key epoch. Invitations now use `10.`.
4. Verify that a remaining member which was offline receives the transition when it synchronizes and retains its history. The removed member cannot obtain the new epoch keys through the signed distribution.

## iOS and Android messenger tests

1. Send both targeted and generic HTTPS invite links through the actual messenger applications in scope.
2. Open each link inside the messenger's embedded browser and confirm the complete fragment survives.
3. In a detected embedded browser, check the instructions for Safari or Chrome and the copy button. Select **Continue here anyway**. Verify that navigation keeps the warning dismissed and hides the install recommendation. Record which apps appear as regular browsers.
4. Verify that an identity created in Safari is not misleadingly claimed to exist inside an isolated embedded browser.
5. Record which messengers strip fragments or open a separate browser. Copy the complete URL and paste it into Join Group in the installed app, confirming that the expected local identity is shown.
6. With a harmless synthetic fragment and a fresh browser session, confirm the invite path serves the web application directly, the marker never appears in an HTTP path or query, and it survives in the final browser URL. Perform this check before testing real invitation links.
7. Check the preview of a synthetic invitation for the public logo and generic joining instructions. Check that opening it preserves the original full link.
8. With preference storage blocked, change the language and relay and confirm Settings explains that both selections last until reload. Confirm an existing identity and group survive reload if IndexedDB works. With IndexedDB writes blocked in an empty profile, verify the copy and retry options. Deny clipboard access and verify manual copying.

## Installable PWA and storage retention

1. Check onboarding, the dashboard, the join confirmation and Settings. On iPhone and iPad, verify the Safari instructions, including on iPads requesting desktop sites. Tap **Share**, then **Add to Home Screen**, and enable **Open as Web App** if offered. On Android, verify the native prompt when available and the Android instructions after dismissal. On desktop, including a narrow window, verify that Fair Money hides the recommendation and the browser can still install it. Confirm the icon, standalone display and absence of installation prompts in each installed app.
2. Launch from the installed icon, create an identity or import an encrypted existing identity and group export. Confirm Settings reports the browser's storage persistence decision and lets the user retry the request. Record the actual result and OS version.
3. Create a group and an expense. Allow the service worker to finish installing, close the app, enable airplane mode and reopen from the icon. Confirm the original identity and data remain accessible, including routes that were never opened online. Make a local expense correction and reload offline again.
4. Reconnect and verify the correction reaches another member. Install a new web build and close all old Fair Money windows in the same context before reopening. Verify the app updates without losing keys or history.
5. Keep the installed iOS app unused for more than seven days while Safari is used daily. Reopen the installed app offline and verify the identity and group history persist. Record the dates, whether persistence was granted, and the result separately from Safari and messenger browser tests.
6. Copy a real invitation from WhatsApp or Telegram into the installed app and verify its fragment, claimant identity, and successful join. Revisit the link in the messenger context and verify the explanation of separate storage.
7. Inspect service worker Cache Storage using a disposable test identity. Only build assets and a canonical index shell should be present. Verify that no invitation URL or relay response becomes a cache entry.

## Release evidence

Record the web and relay commit, devices, OS/browser versions, relay host, pass/fail result, console errors, and screenshots for every failure in [the release-results record](manual-web-test-results.md). Verify the installation, persistence, offline restart, invitations, transfer, corrections and empty-relay recovery on physical devices before release.
