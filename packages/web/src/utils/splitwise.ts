import { parse } from 'csv-parse/browser/esm/sync';
import { expenseDataV3Schema, MAX_AMOUNT_MINOR_UNITS_V3, type ExpenseDataV3, type GroupStateV3 } from '@fair-money/core';
import { amountToMinorUnits } from './expense-splits';
import { currencies, precision } from './money';

export type SplitwiseData = { names: string[]; rows: string[][]; german: boolean; numberFormat?: 'de' | 'en' };
export type RowIssue = 'ambiguous' | 'invalid' | 'duplicate' | 'unbalanced';
export type ImportRow = { index: number; description: string; expense?: ExpenseDataV3; issue?: RowIssue };

export function parseSplitwise(source: string): SplitwiseData {
    if (source.length > 2_000_000) throw new Error('CSV too large');
    const delimiter = source.split(/\r?\n/, 1)[0].includes(';') ? ';' : ',';
    const [header, ...records]: string[][] = parse(source, {
        delimiter, bom: true, skip_empty_lines: true, trim: true, relax_column_count: true, max_record_size: 16000,
    });
    if (!header || header.length < 6 || header.length > 105) throw new Error('Invalid header');
    const fields = header.slice(0, 5).map(field => field.trim().toLowerCase());
    const german = fields[0] === 'datum';
    if (!/^(date|datum),(description|beschreibung),(category|kategorie),(cost|kosten|betrag),(currency|währung)$/.test(fields.join(','))) {
        throw new Error('Invalid header');
    }
    const names = header.slice(5).map(value => value.trim());
    if (names.some(name => !name || name.length > 100)) throw new Error('Invalid name');
    const rows = records.filter(row => row.some(value => value.trim())
        && !(!row[3]?.trim() && /^(total balance|gesamtsaldo|gesamtbilanz|gesamtguthaben)$/i.test(row[1]?.trim())));
    if (!rows.length || rows.length > 1000) throw new Error('Unexpected row count');
    return { names, rows, german };
}

function isoDate(value: string, german: boolean) {
    const parts = value.match(/^(\d{1,2})([./])(\d{1,2})\2(\d{2}|\d{4})$/);
    if (!parts) return value;
    const dayFirst = parts[2] === '.' || german;
    const month = parts[dayFirst ? 3 : 1].padStart(2, '0');
    const day = parts[dayFirst ? 1 : 3].padStart(2, '0');
    return [parts[4].length === 2 ? '20' + parts[4] : parts[4], month, day].join('-');
}

function signature(expense: ExpenseDataV3) {
    return JSON.stringify([expense.expenseDate, expense.description.trim().toLowerCase(), expense.currency,
        expense.amountMinorUnits, expense.paidBy, Object.entries(expense.splits).filter(([, value]) => value).sort()]);
}

function signedAmount(text: string, digits: number, format: SplitwiseData['numberFormat']) {
    const negative = text.startsWith('-');
    const raw = negative ? text.slice(1) : text;
    let normalized = raw;
    if (format) {
        const grouping = format === 'de' ? '.' : ',';
        const separator = format === 'de' ? ',' : '.';
        const [whole, fraction, ...extra] = raw.split(separator);
        if (extra.length || fraction?.includes(grouping)) return NaN;
        if (whole.includes(grouping)) {
            const groups = whole.split(grouping);
            if (!/^\d{1,3}$/.test(groups[0]) || groups.slice(1).some(group => !/^\d{3}$/.test(group))) return NaN;
        }
        normalized = whole.split(grouping).join('') + (fraction === undefined ? '' : '.' + fraction);
    } else {
        if (/^[0-9]+[.,][0-9]{3}$/.test(raw) || (raw.includes(',') && raw.includes('.'))) return NaN;
        normalized = raw.replace(',', '.');
    }
    normalized = normalized.replace(/(\.\d*?)0+$/, '$1');
    return (negative ? -1 : 1) * amountToMinorUnits(normalized, digits);
}

export function previewSplitwise(data: SplitwiseData, ids: string[], group: Pick<GroupStateV3, 'revisions'>): ImportRow[] {
    if (ids.length !== data.names.length || ids.some(id => !id) || new Set(ids).size !== ids.length) return [];
    const seen = new Set<string>();
    for (const revisions of Object.values(group.revisions)) {
        for (const { payload } of revisions) if ('expense' in payload) seen.add(signature(payload.expense));
    }
    return data.rows.map((row, index): ImportRow => {
        const [date, description, category, cost, code, ...shares] = row.map(value => value.trim());
        const item = { index, description: description ?? '' };
        const currency = code?.toUpperCase();
        if (!currencies.includes(currency) || shares.length !== ids.length) return { ...item, issue: 'invalid' };
        const digits = precision(currency);
        const amount = signedAmount(cost, digits, data.numberFormat);
        const net = shares.map(value => signedAmount(value || '0', digits, data.numberFormat));
        if (!(amount > 0) || amount > MAX_AMOUNT_MINOR_UNITS_V3 || !net.every(Number.isSafeInteger)) return { ...item, issue: 'invalid' };
        if (net.reduce((sum, n) => sum + BigInt(n), 0n) !== 0n) return { ...item, issue: 'unbalanced' };
        const payer = net.findIndex(n => n > 0);
        if (payer < 0 || net.filter(n => n > 0).length !== 1 || net[payer] > amount) return { ...item, issue: 'ambiguous' };
        const payment = /^(payment|zahlung|rückzahlung)$/i.test(category);
        if (payment && (net[payer] !== amount || net.filter(n => n < 0).length !== 1)) return { ...item, issue: 'ambiguous' };
        const parsed = expenseDataV3Schema.safeParse({
            description, expenseDate: isoDate(date, data.german), amountMinorUnits: amount, currency, paidBy: ids[payer],
            splits: Object.fromEntries(ids.map((id, i) => [id, (i === payer ? amount : 0) - net[i]])),
            ...(category ? { category } : {}), ...(payment ? { importedPayment: true } : {}),
        });
        if (!parsed.success) return { ...item, issue: 'invalid' };
        const key = signature(parsed.data);
        const duplicate = seen.has(key);
        seen.add(key);
        return { ...item, expense: parsed.data, issue: duplicate ? 'duplicate' : undefined };
    });
}
