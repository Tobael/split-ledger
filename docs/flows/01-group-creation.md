---
mdx:
  format: mdx
---

import useDocusaurusContext from '@docusaurus/useDocusaurusContext';

# Create a group

Start a group for the people who will share expenses, such as friends on a weekend trip. You can add everyone and record expenses before they accept an invitation.

## User flow

1. Open <a href={useDocusaurusContext().siteConfig.url}>Fair Money</a> in your usual browser. If this is your first visit, choose a display name and select **Create Identity**.
2. Select **New Group**, enter a group name and save. Choose a currency for each expense.
3. Open the group and use **Add participant** to enter the other people's names.

Your own participant is already claimed. The other participants can be included in expenses and balances immediately. When someone joins later, their existing expenses stay associated with their participant slot.

## What happens internally

```mermaid
sequenceDiagram
    actor Creator
    participant UI
    participant Core
    participant Store
    participant Relay
    Creator->>UI: Enter group name
    UI->>Core: Create group command
    Core->>Core: Create creator slot and authorize device
    Core->>Core: Sign group operations
    Core->>Store: Persist operations
    Core-->>UI: Show local group immediately
    Creator->>UI: Add participants
    UI->>Core: Create unclaimed slots
    Core->>Store: Persist signed slot operations
    Core->>Relay: Publish encrypted operations when available
```

The [participant model](../design/02-data-models.md) explains why each person keeps a stable slot as their device or identity changes.

## Validation

- Group and participant names meet length limits.
- Participant IDs are random and unique.
- The creator operation has no non-existent parents.
- Later slot operations are signed by the creator's authorized device.
- Relay failure does not roll back local creation.
