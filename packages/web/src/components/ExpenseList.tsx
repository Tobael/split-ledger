import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, Pencil, Trash2 } from 'lucide-react';
import type { ExpenseDataV3, GroupStateV3, GroupId } from '@fair-money/core';
import { useI18n } from '../i18n';
import { useApp } from '../context/AppContext';
import { formatMoney, localDate } from '../utils/money';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Label } from './ui/label';
import { Input, Select } from './ui/input';
import { ConfirmationAction } from './ConfirmationAction';

function Breakdown({ expense, group }: { expense: ExpenseDataV3; group: GroupStateV3 }) {
    const { locale, t } = useI18n();
    const money = (value: number) => formatMoney(BigInt(value), expense.currency, locale);
    return (
        <div className="space-y-1">
            <p className="break-words">{expense.description} · {money(expense.amountMinorUnits)} · {t.groupDetail.paidBy} {group.participants[expense.paidBy]?.displayName}</p>
            <p>{[expense.expenseDate, expense.category].filter(Boolean).join(' · ')}</p>
            {Object.entries(expense.splits).map(([id, value]) => (
                <div key={id} className="flex justify-between gap-2"><span>{group.participants[id]?.displayName}</span><span>{money(value)}</span></div>
            ))}
        </div>
    );
}

function History({ group, id }: { group: GroupStateV3; id: string }) {
    const { locale, t: { groupDetail: text } } = useI18n();
    const entry = group.expenses[id];
    const current = entry.status === 'effective' ? entry.effectiveOperationId : entry.voidOperationId;
    return (
        <ol className="mt-2 space-y-3 text-sm">
            {group.revisions[id].map(({ operationId, createdAt, author, payload }) => (
                <li key={operationId} className="space-y-1 border-l-2 border-pine/50 pl-3">
                    <strong>{payload.type === 'ExpenseCreated' ? text.created : payload.type === 'ExpenseCorrected' ? text.corrected : text.removed}
                        {operationId === current && ` · ${text.current}`}</strong>
                    <p className="text-xs text-muted">{[author, new Date(createdAt).toLocaleString(locale)].filter(Boolean).join(' · ')}</p>
                    {'expense' in payload && <Breakdown expense={payload.expense} group={group} />}
                    {'reason' in payload && <p className="break-words italic">{payload.reason}</p>}
                </li>
            ))}
        </ol>
    );
}

const initial = { query: '', category: '', payer: '', currency: '', from: '', to: '' };

export function ExpenseList({ group }: { group: GroupStateV3 }) {
    const { t, locale } = useI18n();
    const text = t.groupDetail;
    const { voidExpenseV3 } = useApp();
    const [order, setOrder] = useState('newest');
    const [filters, setFilters] = useState(initial);
    const [failed, setFailed] = useState(false);
    const name = (id: string) => group.participants[id]?.displayName ?? '';
    const entries = Object.values(group.expenses);
    const removed = entries.filter(entry => entry.status === 'void');
    const all = entries.filter(entry => entry.status === 'effective').map(entry => ({
        ...entry, date: entry.expense.expenseDate ?? localDate(entry.createdAt),
    }));
    const filtered = all.filter(({ expense, date }) => {
        const { query, category, payer, currency, from, to } = filters;
        return (!category || category === expense.category) && (!payer || payer === expense.paidBy)
            && (!currency || currency === expense.currency) && (!from || date >= from) && (!to || date <= to)
            && [expense.description, expense.category, name(expense.paidBy)].join(' ').toLocaleLowerCase(locale).includes(query.trim().toLocaleLowerCase(locale));
    }).sort((a, b) => {
        if (order === 'payer') {
            const byPayer = name(a.expense.paidBy).localeCompare(name(b.expense.paidBy)) || a.expense.paidBy.localeCompare(b.expense.paidBy);
            if (byPayer) return byPayer;
        }
        const byDate = b.date.localeCompare(a.date) || (b.createdAt ?? 0) - (a.createdAt ?? 0);
        return (order === 'oldest' ? -byDate : byDate) || a.expenseId.localeCompare(b.expenseId);
    });
    const totals = new Map<string, bigint>();
    for (const { expense } of filtered) {
        if (!expense.importedPayment) totals.set(expense.currency, (totals.get(expense.currency) ?? 0n) + BigInt(expense.amountMinorUnits));
    }
    const activeFilters = Object.values(filters).filter(Boolean).length;
    const labels = { category: t.addExpense.category, currency: t.addExpense.currencyLabel, payer: t.addExpense.paidByLabel };
    const options = (key: 'category' | 'currency' | 'payer', title: string, values: string[]) => (
        <div>
            <Label htmlFor={key}>{labels[key]}</Label>
            <Select id={key} value={filters[key]} onChange={event => setFilters({ ...filters, [key]: event.target.value })}>
                <option value="">{title}</option>
                {[...new Set(values.filter(Boolean))].sort().map(value => <option key={value} value={value}>{key === 'payer' ? name(value) : value}</option>)}
            </Select>
        </div>
    );
    const remove = async (id: string) => {
        setFailed(false);
        try { await voidExpenseV3(group.groupId as GroupId, id, text.voidExpenseReason); }
        catch { setFailed(true); }
    };

    return (
        <Card>
            <CardHeader>
                <CardTitle>{text.expensesTitle}</CardTitle>
                {all.length > 0 && <>
                    <details>
                        <summary className="cursor-pointer py-2 text-sm font-medium">{text.filters}{activeFilters > 0 && ` (${activeFilters})`}</summary>
                        <div className="mb-3 grid items-end gap-3 sm:grid-cols-3">
                            <div className="sm:col-span-2">
                                <Label htmlFor="search">{text.search}</Label>
                                <Input id="search" type="search" value={filters.query} onChange={event => setFilters({ ...filters, query: event.target.value })} />
                            </div>
                            {options('category', text.allCategories, all.map(({ expense }) => expense.category ?? ''))}
                            {options('payer', text.allPayers, all.map(({ expense }) => expense.paidBy))}
                            {options('currency', text.allCurrencies, all.map(({ expense }) => expense.currency))}
                            <div>
                                <Label htmlFor="order">{text.expenseOrder}</Label>
                                <Select id="order" value={order} onChange={event => setOrder(event.target.value)}>
                                    <option value="newest">{text.newestFirst}</option>
                                    <option value="oldest">{text.oldestFirst}</option>
                                    <option value="payer">{text.groupByPayer}</option>
                                </Select>
                            </div>
                            <div><Label htmlFor="from">{text.fromDate}</Label><Input id="from" type="date" value={filters.from} onChange={event => setFilters({ ...filters, from: event.target.value })} /></div>
                            <div><Label htmlFor="to">{text.toDate}</Label><Input id="to" type="date" value={filters.to} onChange={event => setFilters({ ...filters, to: event.target.value })} /></div>
                        </div>
                    </details>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span>{filtered.length} / {all.length} · {text.expenseTotal} <strong>{[...totals].map(([code, value]) => formatMoney(value, code, locale)).join(' · ') || '0'}</strong></span>
                        {activeFilters > 0 && <Button size="sm" variant="ghost" onClick={() => setFilters(initial)}>{text.clear}</Button>}
                    </div>
                </>}
            </CardHeader>
            <CardContent className="space-y-3">
                {failed && <Alert>{t.addExpense.saveFailed}</Alert>}
                {!filtered.length && <p className="text-sm">{all.length ? text.nothing : text.noExpenses}</p>}
                {filtered.map(({ expense, expenseId, date }, index) => (
                    <div key={expenseId}>
                        {order === 'payer' && filtered[index - 1]?.expense.paidBy !== expense.paidBy && <h3 className="mb-2 font-semibold">{name(expense.paidBy)}</h3>}
                        <article className="flex flex-col gap-2 rounded-lg border border-rule p-3 sm:flex-row sm:items-start">
                            <details className="min-w-0 flex-1">
                                <summary className="cursor-pointer break-words">
                                    <strong>{expense.description} · {formatMoney(BigInt(expense.amountMinorUnits), expense.currency, locale)}</strong>
                                    <span className="block text-sm text-muted">{[date, expense.importedPayment && text.importedPayment, expense.category, text.paidBy + ' ' + name(expense.paidBy)].filter(Boolean).join(' · ')}</span>
                                </summary>
                                <h4 className="mt-3 text-sm font-semibold">{text.history}</h4>
                                <History group={group} id={expenseId} />
                            </details>
                            <div className="flex shrink-0 gap-1 self-end sm:self-start">
                                {!expense.importedPayment && <Button asChild variant="ghost" size="icon"><Link title={text.repeat} aria-label={text.repeat} to={`/group/${group.groupId}/expense?copy=${expenseId}`}><Copy className="size-4" /></Link></Button>}
                                {!expense.importedPayment && <Button asChild variant="ghost" size="icon"><Link title={text.editExpense} aria-label={text.editExpense} to={`/group/${group.groupId}/expense?edit=${expenseId}`}><Pencil className="size-4" /></Link></Button>}
                                <ConfirmationAction description={text.confirmVoidExpense} onConfirm={() => remove(expenseId)} destructive>
                                    <Button variant="ghost" className="text-red-700 hover:bg-red-50 hover:text-red-800" size="icon" title={text.voidExpense} aria-label={text.voidExpense}><Trash2 className="size-4" /></Button>
                                </ConfirmationAction>
                            </div>
                        </article>
                    </div>
                ))}
                {removed.length > 0 && <details>
                    <summary className="cursor-pointer font-semibold">{text.deleted} ({removed.length})</summary>
                    {removed.map(entry => <History key={entry.expenseId} group={group} id={entry.expenseId} />)}
                </details>}
            </CardContent>
        </Card>
    );
}
