import { describe, expect, it } from 'vitest';
import { parse } from 'csv-parse/browser/esm/sync';
import { createGroupCommandV3, deriveGroupStateV3, generateKeyPair } from '@fair-money/core';
import { parseSplitwise, previewSplitwise } from './splitwise';
import { statement, statementCsv } from './statement';

const a = '018cc251-f400-7000-8000-000000000001';
const b = '018cc251-f400-7000-8000-000000000002';
const header = 'Date,Description,Category,Cost,Currency,Alice,Bob\n';
const line = '2024-02-29,"Tea, ""hot""",Food,10.00,EUR,6,-6';
const empty = { revisions: {} };

describe('Splitwise review', () => {
    it('parses quoted fields, in-file and prior duplicates and the summary footer', () => {
        const file = parseSplitwise('\uFEFF' + header + line + '\n' + line + '\n\n2024-03-01,Total balance,,,EUR,12,-12');
        const items = previewSplitwise(file, [a, b], empty);
        expect(items).toHaveLength(2);
        expect(items[0].expense).toEqual({ description: 'Tea, "hot"', category: 'Food', expenseDate: '2024-02-29',
            amountMinorUnits: 1000, currency: 'EUR', paidBy: a, splits: { [a]: 400, [b]: 600 } });
        expect(items[1].issue).toBe('duplicate');
        const prior = previewSplitwise(file, [a, b], { revisions: { [a]: [{ operationId: 'old', createdAt: 1,
            payload: { type: 'ExpenseCreated', expenseId: a, expense: items[0].expense! } }] } });
        expect(prior[0].issue).toBe('duplicate');
        expect(previewSplitwise(file, [a, a], empty)).toHaveLength(0);
    });

    it('supports German dates, decimal commas, payment rows and currencies with no fractions', () => {
        const file = parseSplitwise('Datum;Beschreibung;Kategorie;Kosten;Währung;Alice;Bob\n5.3.2026;Taxi;Reisen;4,25;EUR;-2,25;2,25\n2026-03-06;Transfer;Zahlung;100.00;JPY;100;-100');
        const [expense, transfer] = previewSplitwise(file, [a, b], empty);
        expect(expense.expense).toMatchObject({ expenseDate: '2026-03-05', paidBy: b, splits: { [a]: 225, [b]: 200 } });
        expect(transfer.expense).toMatchObject({ importedPayment: true, amountMinorUnits: 100, paidBy: a, splits: { [a]: 0, [b]: 100 } });
    });

    it('requires an explicit number format for ambiguous thousands separators', () => {
        const file = parseSplitwise(header + '2026-03-05,Taxi,Travel,"1,200",EUR,600,-600');
        expect(previewSplitwise(file, [a, b], empty)[0].issue).toBe('invalid');
        expect(previewSplitwise({ ...file, numberFormat: 'en' }, [a, b], empty)[0].expense?.amountMinorUnits).toBe(120000);
    });

    it('rejects invalid headers and holds back malformed, ambiguous or unbalanced rows', () => {
        expect(() => parseSplitwise('A,B,C\n1,2,3')).toThrow();
        const file = parseSplitwise(header + ['2026-02-30,Cafe,Food,10,EUR,5,-5', '2026-01-01,Cafe,Food,10,EUR,0,0',
            '2026-01-01,Cafe,Food,10,EUR,5,-4', '2026-01-01,Cafe,Food,10,EUR,11,-11', 'bad'].join('\n'));
        expect(previewSplitwise(file, [a, b], empty).map(row => row.issue)).toEqual(['invalid', 'ambiguous', 'unbalanced', 'ambiguous', 'invalid']);
    });
});

it('exports escaped text, exact decimals and no private metadata', () => {
    const creator = generateKeyPair();
    const group = deriveGroupStateV3([createGroupCommandV3({ groupName: 'Trip', creatorParticipantId: a, creatorDisplayName: '=A1', creator })]);
    group.participants[b] = { participantId: b, displayName: 'Bob', status: 'unclaimed' };
    group.balances.KWD = { [a]: 1001, [b]: -1001 };
    group.expenses[a] = { status: 'effective', effectiveOperationId: 'op', expenseId: a, createdAt: 1, expense: {
        description: ' +SUM(1,2)\n"hello"', paidBy: a, splits: { [b]: 1001 }, amountMinorUnits: 1001, currency: 'KWD',
    } };
    const csv = statementCsv(group);
    const rows = parse(csv, { bom: true });
    expect(rows[1].slice(2)).toEqual(["' +SUM(1,2)\n\"hello\"", '', 'KWD', 'Bob', "'=A1", '1.001']);
    expect(rows[3][7]).toBe('-1.001');
    for (const output of [csv, statement(group, 'en')]) {
        expect(output).not.toContain(creator.publicKey);
        expect(output).not.toContain(group.groupId);
        expect(output).not.toContain(a);
    }
});
