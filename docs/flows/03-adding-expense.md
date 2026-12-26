# Expenses and settlements

With participants in the group, record what each person paid and how the cost should be shared. A participant can be included before they join.

## Add an expense

1. Open the group and select **Add expense**.
2. Enter the description, amount and currency. The form defaults to today and selects you as payer. Change either field if needed and optionally enter a category.
3. Tap names to include or exclude people. Choose **Equal**, **Custom**, **Percent** or **Shares**. Review each amount before saving.

Splitting EUR 120 equally among three people gives EUR 40 each. Shares of 2, 1 and 1 allocate EUR 60, 30 and 30. Percentages must add up to 100. For amounts and percentages the form distributes the remainder among untouched fields. Weighted splits award leftover minor units to the largest fractions first, using participant order for ties.

The form uses the currency’s decimal precision. No conversion takes place. The group stores final amounts, so editing or repeating an expense opens the exact individual amounts.

## Search and edit

Search descriptions, categories and payer names. Combine category, payer, currency and date filters. Totals reflect visible expenses by currency. Expand an expense to inspect the original split, corrections and current version. **Deleted expenses** retains the history of removed records.

**Repeat expense** copies the data with today’s date. **Edit expense** adds a correction with an optional reason. **Remove** voids the entry and preserves the original record.

## Settle balances

Send money outside the app. Use **Record payment** to enter what you actually paid. A payment of EUR 3.25 against EUR 10 leaves EUR 6.75. Payments affect balances and leave expense totals unchanged.

Compare parallel records with actual transfers. If a payment was entered twice, the payer can void the extra record in **Payment history**. This does not transfer money back. For previously disabled participants the group creator can **Reopen slot** and issue a new invitation. The slot keeps its balance.

The dashboard includes archived groups in totals. Archiving applies only on this device and resets on identity import.

## Share and import

Use **Share balances and export CSV** to preview names, balances and payment suggestions. The unencrypted CSV also includes descriptions, categories, one row per positive expense share and payment records. Only share it with trusted people. For device transfer use the [encrypted backup](../identity-backup.md).

1. Open **Import Splitwise CSV** in the destination group and select a UTF-8 group export. The importer accepts English or German headers, commas or semicolons and up to 2 MB, 100 people and 1,000 records.
2. Assign each person column to a distinct slot. The group creator can add missing slots directly. Check automatically matched names.
3. Compare amounts and payers with the original. The importer reconstructs shares from cost and net amounts assuming a single payer. Rows with no unique positive net amount or inconsistent totals stay disabled. Possible duplicates start unchecked.
4. Confirm the selected rows. The app saves the batch locally in one transaction and syncs signed entries. Recognized payment rows appear as imported records affecting balances only. To fix an imported payment, remove it and review the corrected row again.

## What happens internally

```mermaid
sequenceDiagram
    actor User
    participant UI
    participant Core
    participant Store
    participant Relay
    User->>UI: Enter payer, amount, and splits
    UI->>Core: Create expense command
    Core->>Core: Validate participants and exact minor-unit sum
    Core->>Core: Build and sign ExpenseCreated
    Core->>Store: Persist locally
    Core-->>UI: Recompute balances
    Core->>Relay: Publish encrypted operation
```

The [operation validation rules](../design/04-ledger-validation.md) describe how all devices calculate the same effective expense and balances from the signed history.

## Invariants

- Amounts use integer minor units and are positive.
- Splits are non-negative and sum exactly to the amount.
- Payer and split participants exist and are active in the relevant causal state.
- Concurrent corrections follow the protocol's documented deterministic rule.
- Balance sum remains zero.
