import { computeSettlements, type GroupStateV3 } from '@fair-money/core';
import { decimal, formatMoney, localDate, precision } from './money';

export function paymentPlans(group: GroupStateV3) {
    return Object.entries(group.balances).sort(([a], [b]) => a.localeCompare(b)).map(([currency, balances]) => {
        const entries = Object.entries(balances).filter(([, amount]) => amount);
        const active = entries.filter(([id]) => group.participants[id].status !== 'disabled');
        return { currency, entries, blocked: entries.length !== active.length, payments: computeSettlements(new Map(active)) };
    });
}

export function statement(group: GroupStateV3, locale: string) {
    const de = locale === 'de';
    const lines = [group.groupName];
    if (Object.values(group.settlements).some(entry => entry.concurrent)) {
        lines.push(de ? 'Vor dem Überweisen parallel erfasste Zahlungen prüfen.' : 'Check parallel payment entries before transferring money.');
    }
    const plans = paymentPlans(group).filter(plan => plan.entries.length);
    if (!plans.length) lines.push(de ? 'Alles ausgeglichen' : 'All settled up');
    for (const { currency, entries, blocked, payments } of plans) {
        const money = (amount: number) => formatMoney(BigInt(amount), currency, locale);
        lines.push('', currency);
        for (const [id, amount] of entries) lines.push(group.participants[id].displayName + ' · ' + money(amount));
        if (blocked) lines.push(de ? 'Deaktivierte Plätze mit offenem Saldo' : 'Disabled slots with open balances');
        for (const { from, to, amount } of payments) {
            lines.push([group.participants[from].displayName, de ? 'zahlt an' : 'pays', group.participants[to].displayName, money(amount)].join(' '));
        }
    }
    return lines.join('\n');
}

function csvCell(value: string, index: number) {
    if (index === 7 && /^-?\d+(?:\.\d+)?$/.test(value)) return value;
    const safe = /^[\s\uFEFF]*[=+@\-＝＋＠－]|^[\t\r\n]/u.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"', '""') + '"';
}

export function statementCsv(group: GroupStateV3) {
    const rows: string[][] = [['Type', 'Date', 'Description', 'Category', 'Currency', 'From', 'To', 'Amount']];
    const name = (id: string) => group.participants[id].displayName;
    for (const entry of Object.values(group.expenses)) {
        if (entry.status !== 'effective') continue;
        const { expense } = entry;
        for (const [id, share] of Object.entries(expense.splits)) {
            if (!share) continue;
            const payment = expense.importedPayment;
            rows.push([payment ? 'Imported payment' : 'Expense share', expense.expenseDate ?? localDate(entry.createdAt),
                expense.description, expense.category ?? '', expense.currency, name(payment ? expense.paidBy : id),
                name(payment ? id : expense.paidBy), decimal(share, precision(expense.currency))]);
        }
    }
    for (const payment of Object.values(group.settlements)) {
        rows.push([payment.voidedAt ? 'Voided payment' : payment.disputedAt ? 'Disputed payment' : payment.exceedsBalance ? 'Uncounted overpayment' : 'Payment', localDate(payment.createdAt), '', '', payment.currency,
            name(payment.from), name(payment.to), decimal(payment.amountMinorUnits, precision(payment.currency))]);
    }
    for (const { currency, entries, payments } of paymentPlans(group)) {
        for (const [id, amount] of entries) rows.push([group.participants[id].status === 'disabled' ? 'Blocked balance' : 'Balance',
            '', '', '', currency, name(id), '', decimal(amount, precision(currency))]);
        for (const { from, to, amount } of payments) rows.push(['Suggested', '', '', '', currency, name(from), name(to), decimal(amount, precision(currency))]);
    }
    return '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
