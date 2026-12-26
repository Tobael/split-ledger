// ─── English Translations ───

export interface Translations {
    common: {
        cancel: string;
        back: string;
        save: string;
        copy: string;
        copied: string;
        loading: string;
        loadingIdentity: string;
        confirmTitle: string;
        confirm: string;
        you: string;
        creator: string;
        active: string;
        settledUp: string;
        youOwe: string;
        youAreOwed: string;
        members: string;
        member: string;
    };
    onboarding: {
        tagline: string;
        taglineSub: string;
        featureEncrypted: string;
        featureDevice: string;
        featureNoAccount: string;
        getStarted: string;
        whatsYourName: string;
        nameSubtitle: string;
        createIdentityFailed: string;
        createIdentity: string;
        keyHint: string;
        generatingTitle: string;
        generatingSub: string;
        fileImportTitle: string;
        fileImportSubtitle: string;
        identityFileLabel: string;
    };
    dashboard: {
        title: string;
        returnHint: string;
        inviteHint: string;
        joinGroup: string;
        newGroup: string;
        summary: string;
        net: string;
        archive: string;
        restore: string;
        archived: string;
        archiveHint: string;
        archiveFailed: string;
        incomplete: string;
        noGroupsTitle: string;
        noGroupsText: string;
        createGroup: string;
    };
    createGroup: {
        title: string;
        subtitle: string;
        nameLabel: string;
        namePlaceholder: string;
        currencyLabel: string;
        creating: string;
        createButton: string;
    };
    joinGroup: {
        title: string;
        subtitle: string;
        inviteLabel: string;
        nameLabel: string;
        namePlaceholder: string;
        syncing: string;
        joining: string;
        joinButton: string;
        waitingForMember: string;
        missingInviteKey: string;
        invalidInvite: string;
        unsupportedInviteVersion: string;
        loadInvite: string;
        invitedAs: string;
        chooseParticipant: string;
        chooseParticipantPlaceholder: string;
        inviteConsumed: string;
        inviteRevoked: string;
        participantUnavailable: string;
        noOpenSlots: string;
        deviceRevoked: string;
        joinFailed: string;
        copyFailed: string;
        copied: string;
        currentIdentity: string;
        identityHint: string;
        alreadyMember: string;
        openGroup: string;
        joinedTitle: string;
        understood: string;
    };
    groupDetail: {
        filters: string;
        blockedTitle: string;
        csvFile: string;
        previewLabel: string;
        shareTitle: string;
        share: string;
        downloadCsv: string;
        csvNotice: string;
        copyFailed: string;
        csvFailed: string;
        splitwise: string;
        csvHelp: string;
        csvError: string;
        mapping: string;
        assign: string;
        newSlot: string;
        invalid: string;
        duplicate: string;
        ambiguous: string;
        unbalanced: string;
        review: string;
        importAction: string;
        importConfirm: string;
        importFailed: string;
        imported: string;
        selected: string;
        restoreHint: string;
        restoreSlot: string;
        cancelled: string;
        cancelPayment: string;
        cancelPaymentHint: string;
        search: string;
        allCategories: string;
        allPayers: string;
        allCurrencies: string;
        clear: string;
        history: string;
        created: string;
        corrected: string;
        removed: string;
        current: string;
        deleted: string;
        repeat: string;
        nothing: string;
        importedPayment: string;
        fromDate: string;
        toDate: string;
        loadFailed: string;
        addParticipantFailed: string;
        backToGroups: string;
        invite: string;
        addExpense: string;
        inviteLinkTitle: string;
        membersTitle: string;
        balancesTitle: string;
        allSettled: string;
        expensesTitle: string;
        noExpenses: string;
        expenseTotal: string;
        expenseOrder: string;
        newestFirst: string;
        oldestFirst: string;
        groupByPayer: string;
        paidBy: string;
        confirmSettleUp: string;
        paymentHistory: string;
        concurrentPayments: string;
        parallelPayment: string;
        paymentAmount: string;
        paymentLimit: string;
        remainingPayment: string;
        markAsPaid: string;
        settlementDescription: string;
        deleteGroup: string;
        confirmDelete: string;
        accessDeniedTitle: string;
        accessDeniedText: string;
        waitingForMemberTitle: string;
        waitingForMemberText: string;
        addParticipant: string;
        participantNameLabel: string;
        createInviteForParticipant: string;
        replaceInviteForParticipant: string;
        copyInvite: string;
        voidExpense: string;
        voidExpenseReason: string;
        confirmVoidExpense: string;
        editExpense: string;
        disabledBalance: string;
        invitePayer: string;
        openBalance: string;
        payerMustSettle: string;
        settling: string;
        renameParticipant: string;
        saveParticipantName: string;
        disableParticipant: string;
        resetParticipant: string;
        confirmDisableParticipant: string;
        confirmResetParticipant: string;
        createGenericInvite: string;
        revokeOpenInvites: string;
        openInviteGroupFull: string;
        revokeOpenInvitesFailed: string;
        genericInviteHelp: string;
        confirmReplaceInvite: string;
        confirmRevokeOpenInvites: string;
        inviteFailed: string;
        participantClaimed: string;
        participantUnclaimed: string;
        settlementFailed: string;
        renameParticipantFailed: string;
        disableParticipantFailed: string;
        resetParticipantFailed: string;
    };
    addExpense: {
        percent: string;
        shares: string;
        category: string;
        date: string;
        categories: string[];
        choosePayer: string;
        selectPeople: string;
        percentHint: string;
        weightsHint: string;
        saveFailed: string;
        reason: string;
        backTo: string;
        title: string;
        descriptionLabel: string;
        descriptionPlaceholder: string;
        amountLabel: string;
        currencyLabel: string;
        paidByLabel: string;
        splitLabel: string;
        equal: string;
        custom: string;
        eligible: string;
        excluded: string;
        customSplitHelp: string;
        splitEqually: string;
        perPerson: string;
        splitMismatch: (splitTotal: string, amount: string) => string;
        invalidAmount: string;
        invalidLedger: string;
        adding: string;
        addButton: string;
        saving: string;
        saveButton: string;
        correctionReason: string;
    };
    pwa: {
        forceReload: string;
        forceHint: string;
        refreshing: string;
        refreshFailed: string;
        recovery: string;
        title: string;
        installedTitle: string;
        installNow: string;
        installBenefits: string;
        launchInstalled: string;
        iosInstall: string;
        androidInstall: string;
        installFirst: string;
        transferExistingIdentity: string;
        existingIdentityHint: string;
        inviteCopyHint: string;
        embeddedTitle: string;
        embeddedHint: string;
        openInSafari: string;
        openInChrome: string;
        safariSteps: string;
        chromeSteps: string;
        pasteInvite: string;
        continueHere: string;
        storageTitle: string;
        installedContext: string;
        browserContext: string;
        storageOpenFailed: string;
        reload: string;
        checking: string;
        persistent: string;
        bestEffort: string;
        unavailable: string;
        requestPersistence: string;
        backupHint: string;
    };
    settings: {
        title: string;
        subtitle: string;
        identityTitle: string;
        displayNameLabel: string;
        rootKeyLabel: string;
        deviceTitle: string;
        transferTitle: string;
        transferDescription: string;
        exportButton: string;
        importButton: string;
        passwordPrompt: string;
        passwordMinLength: string;
        exporting: string;
        importing: string;
        exportSuccess: string;
        importSuccess: string;
        renameSuccess: string;
        importWarning: string;
        retiredBackup: string;
        importError: string;
        wrongPassword: string;
        authorizedDevices: string;
        unknownDevice: string;
        thisDevice: string;
        revoke: string;
        confirmRevoke: string;
        deviceRevoked: string;
        deviceRevokedLabel: string;
        revokeFailed: string;
        exportFailed: string;
        renameFailed: string;
        groupAccessCount: (count: number) => string;
        securityTitle: string;
        securityIdentity: (algorithm: string) => string;
        securitySigned: string;
        securityRelay: string;
        languageTitle: string;
        languageTemporary: string;
        relayTitle: string;
        relayDescription: string;
        relayUrlLabel: string;
        relaySaved: string;
        relayTemporary: string;
        relayInvalid: string;
        dangerZone: string;
        dangerZoneDesc: string;
        deleteAccount: string;
        deleteConfirm: string;
    };
    nav: {
        groups: string;
    };
    connection: {
        online: string;
        syncing: string;
        relayOffline: string;
        deviceOffline: string;
        offline: string;
        relayUnavailable: string;
    };
    footer: {
        docs: string;
        impressum: string;
        privacy: string;
    };
}

const en: Translations = {
    common: {
        cancel: 'Cancel',
        back: 'Back',
        save: 'Save',
        copy: 'Copy to Clipboard',
        copied: '✓ Copied!',
        loading: 'Loading…',
        loadingIdentity: 'Loading secure identity storage…',
        confirmTitle: 'Please confirm',
        confirm: 'Confirm',
        you: 'you',
        creator: 'Creator',
        active: 'Active',
        settledUp: 'settled up',
        youOwe: 'you owe',
        youAreOwed: 'you are owed',
        members: 'members',
        member: 'member',
    },
    onboarding: {
        tagline: 'Split the bill. Keep it private.',
        taglineSub: 'Your group history stays on your devices.',
        featureEncrypted: 'End-to-end encrypted',
        featureDevice: 'Works offline',
        featureNoAccount: 'No account required',
        getStarted: 'Get Started',
        whatsYourName: "What's your name?",
        nameSubtitle: 'This is how other group members will see you.',
        createIdentityFailed: 'Could not create your identity. Check that your browser can save local data and try again.',
        createIdentity: 'Create Identity',
        keyHint: '🔑 A unique cryptographic identity will be generated on your device. No passwords, no accounts.',
        generatingTitle: 'Generating your identity…',
        generatingSub: 'Creating cryptographic keys on your device',
        fileImportTitle: 'Import your identity',
        fileImportSubtitle: 'Select an encrypted Fair Money identity file and enter its password.',
        identityFileLabel: 'Encrypted identity file',
    },
    dashboard: {
        title: 'Your Groups',
        returnHint: 'You can always find all groups for your current identity at',
        inviteHint: 'An invitation is only needed the first time you join a group. Afterwards, open the home page or the app icon.',
        joinGroup: 'Join Group',
        newGroup: 'New Group',
        summary: 'Your balances across all groups',
        net: 'Net balance',
        archive: 'Archive',
        restore: 'Restore',
        archived: 'Archive on this device',
        archiveHint: 'Archived groups remain in the totals and continue to sync.',
        archiveFailed: 'Could not save your archive change.',
        incomplete: 'Totals exclude groups with missing history. A member with that history needs to come online.',
        noGroupsTitle: 'No groups yet',
        noGroupsText: 'Create a new group or join an existing one to start tracking shared expenses.',
        createGroup: 'Create Group',
    },
    createGroup: {
        title: 'Create Group',
        subtitle: 'Start a new expense-sharing group',
        nameLabel: 'Group Name',
        namePlaceholder: 'e.g., Summer Trip 2026',
        currencyLabel: 'Currency',
        creating: 'Creating…',
        createButton: 'Create Group',
    },
    joinGroup: {
        title: 'Join Group',
        subtitle: 'Paste an invite link from a group member',
        inviteLabel: 'Invite Link',
        nameLabel: 'Your Display Name',
        namePlaceholder: 'How others will see you',
        joining: 'Joining…',
        syncing: 'Syncing group data…',
        joinButton: 'Join Group',
        waitingForMember: 'This relay does not currently have the group history. Ask another group member with this group on their device to come online, then try again.',
        missingInviteKey: 'The invite link is missing its decryption key. Copy the complete original link from the message and paste it here.',
        invalidInvite: 'The invite link could not be verified. Paste the complete original link or ask the sender for a new invitation.',
        unsupportedInviteVersion: 'This invitation uses an unsupported protocol. Ask the group creator for a new link or update Fair Money.',
        loadInvite: 'Load invite',
        invitedAs: 'You were invited as',
        chooseParticipant: 'Choose your participant identity',
        chooseParticipantPlaceholder: 'Select a participant',
        inviteConsumed: 'This single-use invitation has already been used. If you have already joined, open Fair Money with your original identity or import its backup. Otherwise, ask the sender for a new link.',
        inviteRevoked: 'The sender revoked or replaced this invitation. Ask for the latest link.',
        participantUnavailable: 'The participant slot is no longer available for this invitation. If you already joined, use your original identity. Otherwise, ask the creator for a new invitation.',
        noOpenSlots: 'There are no eligible free participant slots at the moment. Ask the group creator to add your spot or issue a new invitation for a reassigned slot. If you already joined, use your original identity.',
        deviceRevoked: 'This device was revoked. Import your identity on an authorized device.',
        joinFailed: 'The group could not be joined right now. Check your connection and load the invitation again.',
        copyFailed: 'Could not copy the link. Copy the full text manually.',
        copied: 'Link copied',
        currentIdentity: 'Current identity',
        identityHint: 'Already using Fair Money elsewhere? Import the identity from your usual app or browser before joining.',
        alreadyMember: 'You already belong to this group as',
        openGroup: 'Open group',
        joinedTitle: 'You are a member of this group!',
        understood: 'Got it',
    },
    groupDetail: {
        filters: "Filters and sorting",
        blockedTitle: "Outstanding balances",
        csvFile: "CSV file",
        previewLabel: "Preview",
        shareTitle: "Share balances and export CSV",
        share: "Share summary",
        downloadCsv: "Download CSV",
        csvNotice: "The summary shows names and balances. The unencrypted CSV also contains expense shares, payment records and suggestions. Only send it to people you trust.",
        copyFailed: "Could not share. Select the text to copy it manually.",
        csvFailed: "Download failed.",
        splitwise: "Import Splitwise CSV",
        csvHelp: "Select a UTF-8 group export with English or German headers. Up to 2 MB, 1,000 rows and 100 people. Your file stays on this device.",
        csvError: "Cannot read this group export. Check the header, format and file size.",
        mapping: "Assign each CSV column to a different participant. Only the group creator can add new slots.",
        assign: "Select a person",
        newSlot: "Create a new slot",
        invalid: "Invalid date, amount, currency or columns",
        duplicate: "Possible duplicate",
        ambiguous: "Payer unclear",
        unbalanced: "Balances do not add up to zero",
        review: "Check the payer and amounts. Only selected rows will be added to the group. Imported payments affect balances without counting as expenses.",
        importAction: "Import selected rows",
        importConfirm: "Add the selected records and any new people to the group? They will sync with other members.",
        importFailed: "Import failed. Check your permissions, reload the group and review the file again.",
        imported: "Records imported",
        selected: "Selected",
        restoreHint: "Reopen this slot with its current balance? A new invitation is required.",
        restoreSlot: "Reopen slot",
        cancelled: "Voided",
        cancelPayment: "Void entry",
        cancelPaymentHint: "Void this payment record? Balances will be recalculated. This does not move money.",
        search: "Search expenses",
        allCategories: "All categories",
        allPayers: "All payers",
        allCurrencies: "All currencies",
        clear: "Reset filters",
        history: "Change history",
        created: "Created",
        corrected: "Edited",
        removed: "Deleted",
        current: "Current",
        deleted: "Deleted expenses",
        repeat: "Repeat expense",
        nothing: "No matching expenses",
        importedPayment: "Imported payment",
        fromDate: "From date",
        toDate: "To date",
        loadFailed: 'Could not load the group. Reload Fair Money and try again.',
        addParticipantFailed: 'Could not add the participant. Please try again.',
        backToGroups: 'Groups',
        invite: 'Invite',
        addExpense: 'Add expense',
        inviteLinkTitle: 'Invite Link',
        membersTitle: 'Members',
        balancesTitle: 'Balances',
        allSettled: 'All settled up',
        expensesTitle: 'Expenses',
        noExpenses: 'No expenses yet. Add one to get started!',
        expenseTotal: 'Total spent',
        expenseOrder: 'View',
        newestFirst: 'Newest first',
        oldestFirst: 'Oldest first',
        groupByPayer: 'Group by payer',
        paidBy: 'Paid by',
        confirmSettleUp: 'Record this payment already made?',
        paymentHistory: 'Payment history',
        concurrentPayments: 'Payments were recorded in parallel. Before sending more money, check whether both payments took place.',
        parallelPayment: 'Recorded in parallel',
        paymentAmount: 'Amount paid',
        paymentLimit: 'Enter a positive amount up to the suggested payment.',
        remainingPayment: 'Remaining on this payment',
        markAsPaid: 'Record payment',
        settlementDescription: 'Settlement',
        deleteGroup: 'Delete Group',
        confirmDelete: 'Are you sure you want to delete this group? This cannot be undone.',
        accessDeniedTitle: 'Access Denied',
        accessDeniedText: 'You are not a member of this group or the group does not exist locally.',
        waitingForMemberTitle: 'Waiting for group history',
        waitingForMemberText: 'Another group member who has the missing history needs to come online. Your existing local data remains available.',
        addParticipant: 'Add participant',
        participantNameLabel: 'Participant name',
        createInviteForParticipant: 'Create invite',
        replaceInviteForParticipant: 'Replace invite',
        copyInvite: 'Copy invite',
        voidExpense: 'Remove',
        voidExpenseReason: 'Expense removed',
        confirmVoidExpense: 'Remove this expense? The signed history remains available for audit.',
        editExpense: 'Edit expense',
        disabledBalance: 'Payment blocked because a participant is disabled. The group creator can reopen the slot.',
        invitePayer: 'The group creator needs to invite the payer. They can record the payment after joining.',
        openBalance: 'Settle all balances before disabling this participant.',
        payerMustSettle: 'The paying participant must record this payment.',
        settling: 'Recording…',
        renameParticipant: 'Rename',
        saveParticipantName: 'Save name',
        disableParticipant: 'Disable',
        resetParticipant: 'Reassign lost identity',
        confirmDisableParticipant: 'Disable this participant? Existing expenses remain in the history, but the participant cannot be used for new expenses.',
        confirmResetParticipant: 'Reset this claimed participant identity? This does not recover its key. It removes the current identity binding and allows a new person or device to claim the same participant and balances.',
        createGenericInvite: 'Create open group invite',
        revokeOpenInvites: 'Revoke all open invites',
        openInviteGroupFull: 'All participant slots are currently claimed. Existing open invitations can be used again for newly added slots until you revoke them.',
        revokeOpenInvitesFailed: 'Could not revoke all open invitations. Reload the group and try again.',
        genericInviteHelp: 'Share only with the group. Anyone with the link can claim one free slot per identity without your approval. The link covers future slots until revoked.',
        confirmReplaceInvite: 'Replace this invitation? All earlier links for this participant will stop working.',
        confirmRevokeOpenInvites: 'Revoke all outstanding open invitations? The shared links will stop authorizing new claims.',
        inviteFailed: 'Could not create the invitation. Reload the group and try again.',
        participantClaimed: 'Joined',
        participantUnclaimed: 'Not joined',
        settlementFailed: 'Payment failed. Check current balances and device permissions.',
        renameParticipantFailed: 'Unable to rename participant',
        disableParticipantFailed: 'Unable to disable participant',
        resetParticipantFailed: 'Unable to reset participant identity',
    },
    addExpense: {
        percent: "Percent",
        shares: "Shares",
        category: "Category",
        date: "Expense date",
        categories: ["Groceries", "Dining", "Travel", "Housing", "Leisure", "Other"],
        choosePayer: "Select payer",
        selectPeople: "Tap a name to include or exclude someone.",
        percentHint: "Percentages must total 100%.",
        weightsHint: "Enter at least one positive share.",
        saveFailed: "Could not save. Check your permissions and the current group.",
        reason: "Reason for change (optional)",
        backTo: 'Back to',
        title: 'Add Expense',
        descriptionLabel: 'Description',
        descriptionPlaceholder: "e.g., Dinner at Luigi's",
        amountLabel: 'Amount',
        currencyLabel: 'Currency',
        paidByLabel: 'Paid by',
        splitLabel: 'Split',
        equal: 'Equal',
        custom: 'Custom',
        eligible: 'Included',
        excluded: 'Excluded',
        customSplitHelp: 'Click a participant to include or exclude them. The remaining amount is split equally among shares you haven’t edited.',
        splitEqually: 'Split equally:',
        perPerson: 'per person',
        splitMismatch: (splitTotal: string, amount: string) =>
            `Split total (${splitTotal}) doesn't match amount (${amount})`,
        invalidAmount: 'Please enter a valid amount',
        invalidLedger: 'Invalid ledger state',
        adding: 'Adding…',
        addButton: 'Add Expense',
        saving: 'Saving…',
        saveButton: 'Save changes',
        correctionReason: 'Expense edited',
    },
    pwa: {
        forceReload: "Force reload",
        forceHint: "Load the latest app files and restart? Saved groups, identity and settings stay on this device. Unsaved input in this tab will be lost.",
        refreshing: "Loading latest version…",
        refreshFailed: "Update failed. Check your connection and try again. Your saved data is still here.",
        recovery: "Open this page in the browser or installed app that needs updating. The server version is shown below.",
        title: 'Install Fair Money — recommended',
        installedTitle: 'Fair Money is installed',
        installNow: 'Install now',
        installBenefits: 'Open Fair Money from your Home Screen, even offline.',
        launchInstalled: 'Open Fair Money using its new app icon.',
        iosInstall: 'Open Fair Money in Safari. Tap Share, then Add to Home Screen. Enable Open as Web App if offered.',
        androidInstall: 'On Android, open your browser menu and choose Install app or Add to Home screen if available.',
        installFirst: 'We recommend installing first and then creating or importing your identity in the app.',
        transferExistingIdentity: 'Export your identity and groups under Account Transfer in Settings. If your groups are missing in the app, import the encrypted backup there.',
        existingIdentityHint: 'Used Fair Money before? Open your usual app or import your encrypted identity and group export to continue with the same identity.',
        inviteCopyHint: 'Messenger browsers can have separate storage. Copy the full link and paste it into Join Group where you normally use Fair Money.',
        embeddedTitle: 'Open in your usual browser',
        embeddedHint: 'This browser may be part of another app. Your groups and identity may only be available here.',
        openInSafari: 'How to open Fair Money in Safari',
        openInChrome: 'How to open Fair Money in Chrome',
        safariSteps: 'Tap Share or open the menu and choose Open in Safari. If that option is missing, copy the link and paste it into the Safari address bar.',
        chromeSteps: 'Open the three-dot menu and choose Open in browser. If that option is missing, copy the link and paste it into the Chrome address bar.',
        pasteInvite: 'Already using the installed app? Paste the link into Join Group there.',
        continueHere: 'Continue here anyway',
        storageTitle: 'Local storage',
        installedContext: 'You are using the installed Fair Money web app.',
        browserContext: 'You are using Fair Money in a browser tab or embedded browser.',
        storageOpenFailed: 'Fair Money cannot access local storage here. Open the link in your usual browser or reload the app.',
        reload: 'Reload app',
        checking: 'Checking storage protection…',
        persistent: 'Persistent storage granted by this browser.',
        bestEffort: 'The browser has not granted persistent storage. It may remove local data to free space.',
        unavailable: 'This browser could not confirm persistent storage.',
        requestPersistence: 'Request persistent storage',
        backupHint: 'Keep an encrypted identity and group export. Removing the app, clearing site data or losing the device can remove your local keys.',
    },
    settings: {
        title: 'Settings',
        subtitle: 'Your identity and devices',
        identityTitle: 'Identity',
        displayNameLabel: 'Display Name',
        rootKeyLabel: 'Root Public Key',
        deviceTitle: 'This Device',
        transferTitle: 'Account Transfer',
        transferDescription: 'Copy your identity and all current groups to another browser or device. Both devices can edit and sync. New groups are shared automatically when the devices synchronize.',
        exportButton: 'Export identity and groups',
        importButton: 'Import identity and groups',
        passwordPrompt: 'Backup password',
        passwordMinLength: 'Password must be at least 12 characters',
        exporting: 'Encrypting…',
        importing: 'Decrypting…',
        exportSuccess: 'Identity exported successfully!',
        importSuccess: 'Identity imported successfully',
        renameSuccess: 'Name updated successfully!',
        importWarning: 'This will replace your current identity. Make sure you have a backup.',
        retiredBackup: 'This backup belongs to the retired protocol. Create a new identity or import a protocol v3 backup.',
        importError: 'Failed to import identity',
        wrongPassword: 'Wrong password',
        authorizedDevices: 'Authorized Devices',
        unknownDevice: 'Unknown Device',
        thisDevice: 'This Device',
        revoke: 'Revoke',
        confirmRevoke: 'Revoke this device for this identity? After synchronization it can no longer make changes or automatically receive new groups. Copies of data already downloaded remain on the device.',
        deviceRevoked: 'Revocation saved. Other devices apply it when they next synchronize.',
        deviceRevokedLabel: 'Revoked',
        revokeFailed: 'Failed to revoke device',
        exportFailed: 'Failed to export identity',
        renameFailed: 'Failed to update name',
        groupAccessCount: (count: number) => `${count} ${count === 1 ? 'group' : 'groups'}`,
        securityTitle: 'Security',
        securityIdentity: (algorithm: string) => `${algorithm} cryptographic identity`,
        securitySigned: 'Signed, tamper-evident operation history',
        securityRelay: 'Disposable encrypted relays; complete history remains on member devices',
        languageTitle: 'Language',
        languageTemporary: 'The language applies until you reload. This browser could not save your preference.',
        relayTitle: 'Relay server',
        relayDescription: 'New groups use this relay for encrypted synchronization. Existing groups keep the relay contained in their group access data.',
        relayUrlLabel: 'WebSocket relay URL',
        relaySaved: 'Relay preference saved',
        relayTemporary: 'New groups will use this relay until you reload. This browser could not save your preference.',
        relayInvalid: 'Enter a valid secure relay URL, for example wss://relay.example.org/ws/v3',
        dangerZone: 'Danger Zone',
        dangerZoneDesc: 'Irreversibly delete your account, keys, and local data from this device. You will lose access to all groups unless you have a backup.',
        deleteAccount: 'Delete Account',
        deleteConfirm: 'Are you absolutely sure? This will delete all your local keys and data irreversibly.',
    },
    nav: {
        groups: 'Groups',
    },
    connection: {
        online: 'Online',
        syncing: 'Syncing',
        relayOffline: 'Relay offline',
        deviceOffline: 'Offline',
        offline: 'You are offline. Changes remain saved on this device and will synchronize when a connection returns.',
        relayUnavailable: 'Relay offline. You can keep working locally. Sync and invitations may be delayed.',
    },
    footer: {
        docs: 'Documentation',
        impressum: 'Legal Notice',
        privacy: 'Privacy Policy',
    },
};

export default en;
