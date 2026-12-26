import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useI18n } from '../i18n';
import { MAX_AMOUNT_MINOR_UNITS_V3, type GroupId, type GroupStateV3, type ExpenseDataV3 } from '@fair-money/core';
import { amountToMinorUnits, equalParticipantSplits, rebalanceCustomSplits, weightedSplits } from '../utils/expense-splits';
import { currencies, decimal, formatMoney, localDate, precision } from '../utils/money';
import { ArrowLeft, Check, X } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type Mode = 'equal' | 'custom' | 'percent' | 'shares';

export function AddExpense() {
    const groupId = useParams().id as GroupId;
    const [params] = useSearchParams();
    const { getGroupStateV3 } = useApp();
    const { t } = useI18n();
    const [group, setGroup] = useState<GroupStateV3 | null>();
    const edit = params.get('edit');
    const source = edit ?? params.get('copy');

    useEffect(() => {
        let active = true;
        void getGroupStateV3(groupId).then(result => { if (active) setGroup(result); },
            () => { if (active) setGroup(null); });
        return () => { active = false; };
    }, [groupId, getGroupStateV3]);

    const entry = source && group?.expenses[source];
    if (group === null || (group && source && (!entry || entry.status !== 'effective' || entry.expense.importedPayment))) {
        return <Alert>{t.groupDetail.loadFailed} <Link to={`/group/${groupId}`}>{t.common.back}</Link></Alert>;
    }
    if (!group || group.groupId !== groupId) return <p>{t.common.loading}</p>;
    return <ExpenseForm key={groupId + params.toString()} group={group} edit={edit}
        initial={entry && entry.status === 'effective' ? entry.expense : undefined}
        originalDate={entry && entry.status === 'effective' ? entry.createdAt : undefined} />;
}

function ExpenseForm({ group, edit, initial, originalDate }: {
    group: GroupStateV3; edit: string | null; initial?: ExpenseDataV3; originalDate?: number;
}) {
    const navigate = useNavigate();
    const { identity, createExpenseV3, correctExpenseV3 } = useApp();
    const { t, locale } = useI18n();
    const labels = t.addExpense;
    const groupId = group.groupId as GroupId;
    const members = Object.values(group.participants).filter(member => member.status !== 'disabled');
    const ids = members.map(member => member.participantId);
    const mine = members.find(member => member.claimedRootPublicKey === identity?.rootKeyPair.publicKey)?.participantId;
    const previous = Object.values(group.expenses).filter(item => item.status === 'effective');
    const [description, setDescription] = useState(initial?.description ?? '');
    const [category, setCategory] = useState(initial?.category ?? '');
    const [date, setDate] = useState(() => edit ? initial?.expenseDate ?? localDate(originalDate) : localDate());
    const [currency, setCurrency] = useState(initial?.currency ?? previous.at(-1)?.expense.currency ?? 'EUR');
    const digits = precision(currency);
    const [amount, setAmount] = useState(() => initial ? decimal(initial.amountMinorUnits, digits) : '');
    const [paidBy, setPaidBy] = useState(initial?.paidBy ?? mine ?? '');
    const [mode, setMode] = useState<Mode>(initial ? 'custom' : 'equal');
    const [excluded, setExcluded] = useState(() => new Set(initial ? ids.filter(id => !initial.splits[id]) : []));
    const [values, setValues] = useState<Record<string, string>>(() => initial
        ? Object.fromEntries(ids.map(id => [id, decimal(initial.splits[id] ?? 0, digits)])) : {});
    const [manual, setManual] = useState(() => new Set<string>());
    const [reason, setReason] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [failed, setFailed] = useState(false);
    const eligible = ids.filter(id => !excluded.has(id));
    const total = amountToMinorUnits(amount, digits);
    const percent = mode === 'percent';
    const inputs = mode === 'shares' ? Object.fromEntries(ids.map(id => [id, values[id] ?? '1']))
        : initial && mode === 'custom' && !manual.size && Object.keys(values).length ? values
            : rebalanceCustomSplits(ids, percent ? '100' : amount, excluded, manual, values, percent ? 2 : digits);
    const parts = ids.map(id => excluded.has(id) ? 0 : amountToMinorUnits(inputs[id], mode === 'custom' ? digits : 2));
    const validParts = parts.every(Number.isSafeInteger);
    const sum = validParts ? parts.reduce((acc, n) => acc + n, 0) : NaN;
    function preview() {
        if (!(total > 0) || total > MAX_AMOUNT_MINOR_UNITS_V3 || !eligible.length) return null;
        if (mode === 'equal') return equalParticipantSplits(ids, total, excluded);
        if (mode === 'custom') return sum === total ? Object.fromEntries(ids.map((id, i) => [id, parts[i]])) : null;
        return weightedSplits(ids, total, parts, percent);
    }
    const splits = preview();

    function switchMode(next: Mode) {
        if (next === mode) return;
        setMode(next);
        setManual(new Set());
        setValues({});
    }

    function toggle(id: string) {
        const next = new Set(excluded);
        if (next.has(id)) next.delete(id);
        else if (eligible.length > 1) next.add(id);
        setExcluded(next);
        const fixed = new Set(manual);
        fixed.delete(id);
        setManual(fixed);
        if (!fixed.size && mode !== 'shares') setValues({});
    }

    async function save() {
        if (!splits || !ids.includes(paidBy) || !description.trim() || !date || submitting) return;
        setSubmitting(true);
        setFailed(false);
        const expense: ExpenseDataV3 = {
            description: description.trim(), amountMinorUnits: total, currency, expenseDate: date, paidBy, splits,
            ...(category.trim() ? { category: category.trim() } : {}),
            ...(initial?.importedPayment ? { importedPayment: true } : {}),
        };
        try {
            if (edit) await correctExpenseV3(groupId, edit, expense, reason.trim() || labels.correctionReason);
            else await createExpenseV3(groupId, expense);
            navigate(`/group/${groupId}`);
        } catch {
            setFailed(true);
            setSubmitting(false);
        }
    }

    const categories = [...new Set([...labels.categories, ...previous.map(item => item.expense.category).filter(Boolean)])];
    return (
        <div className="mx-auto max-w-xl">
            <Link to={`/group/${groupId}`} className="mb-3 inline-flex items-center gap-1 text-sm"><ArrowLeft className="size-4" />{labels.backTo} {group.groupName}</Link>
            <Card>
                <CardHeader><CardTitle className="text-xl normal-case">{edit ? t.groupDetail.editExpense : labels.title}</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                    <div>
                        <Label htmlFor="expense-description">{labels.descriptionLabel}</Label>
                        <Input id="expense-description" placeholder={labels.descriptionPlaceholder} value={description}
                            maxLength={500} onChange={event => setDescription(event.target.value)} autoFocus />
                    </div>
                    <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3">
                        <div>
                            <Label htmlFor="expense-amount">{labels.amountLabel}</Label>
                            <Input id="expense-amount" className="font-semibold" inputMode="decimal" maxLength={24}
                                placeholder={decimal(0, digits)} value={amount} onChange={event => setAmount(event.target.value)} />
                        </div>
                        <div>
                            <Label htmlFor="expense-currency">{labels.currencyLabel}</Label>
                            <Select id="expense-currency" value={currency} onChange={event => setCurrency(event.target.value)}>
                                {[...new Set(['EUR', 'USD', 'GBP', 'CHF', currency, ...currencies])].map(code => <option key={code}>{code}</option>)}
                            </Select>
                        </div>
                    </div>
                    {total > MAX_AMOUNT_MINOR_UNITS_V3 && <Alert>{locale === 'de' ? 'Der Betrag überschreitet das Limit.' : 'The amount exceeds the limit.'} {formatMoney(BigInt(MAX_AMOUNT_MINOR_UNITS_V3), currency, locale)}</Alert>}
                    <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                            <Label htmlFor="expense-date">{labels.date}</Label>
                            <Input id="expense-date" type="date" value={date} onChange={event => setDate(event.target.value)} />
                        </div>
                        <div>
                            <Label htmlFor="expense-category">{labels.category}</Label>
                            <Input id="expense-category" list="categories" value={category} maxLength={100} onChange={event => setCategory(event.target.value)} />
                            <datalist id="categories">{categories.map(item => <option key={item} value={item} />)}</datalist>
                        </div>
                    </div>
                    <div>
                        <Label htmlFor="paid-by">{labels.paidByLabel}</Label>
                        <Select id="paid-by" value={paidBy} onChange={event => setPaidBy(event.target.value)}>
                            {!ids.includes(paidBy) && <option value={paidBy} disabled>{labels.choosePayer}</option>}
                            {members.map(({ participantId, displayName }) => <option key={participantId} value={participantId}>{displayName}{mine === participantId ? ` (${t.common.you})` : ''}</option>)}
                        </Select>
                    </div>
                    <fieldset className="space-y-2">
                        <legend className="text-sm font-semibold">{labels.splitLabel}</legend>
                        <div className="grid grid-cols-2 gap-1 rounded-lg bg-sage p-1 sm:grid-cols-4">
                            {(['equal', 'custom', 'percent', 'shares'] as const).map(item => (
                                <Button key={item} size="sm" variant={mode === item ? 'default' : 'ghost'} aria-pressed={mode === item}
                                    onClick={() => switchMode(item)}>{labels[item]}</Button>
                            ))}
                        </div>
                        <p className="text-xs text-muted">{mode === 'custom' || percent ? labels.customSplitHelp : labels.selectPeople}</p>
                        {members.map(({ participantId: id, displayName }) => (
                            <div key={id} className={`flex flex-wrap items-center gap-2 rounded-lg border border-rule p-2 text-sm ${excluded.has(id) ? '' : 'bg-sage/60'}`}>
                                <Button variant="ghost" size="sm" className="min-w-20 flex-1 justify-start px-1" onClick={() => toggle(id)}
                                    aria-pressed={!excluded.has(id)} disabled={!excluded.has(id) && eligible.length === 1}>
                                    {excluded.has(id) ? <X className="size-4" /> : <Check className="size-4 text-emerald-700" />}
                                    <span className="truncate">{displayName}</span>
                                </Button>
                                {mode !== 'equal' && <label className="flex items-center gap-1">
                                    <Input className="w-24 text-right" inputMode="decimal" value={excluded.has(id) ? '0' : inputs[id]}
                                        aria-label={displayName} maxLength={24} disabled={excluded.has(id)} onChange={event => {
                                            setManual(new Set(manual).add(id));
                                            setValues({ ...values, [id]: event.target.value });
                                        }} />{percent && '%'}
                                </label>}
                                {splits && mode !== 'custom' && <strong>{formatMoney(BigInt(splits[id]), currency, locale)}</strong>}
                            </div>
                        ))}
                        {amount && !splits && <Alert>{!(total > 0) || !validParts ? labels.invalidAmount : percent ? labels.percentHint
                            : mode === 'custom' ? labels.splitMismatch(decimal(sum, digits), decimal(total, digits)) : labels.weightsHint}</Alert>}
                    </fieldset>
                    {edit && <div><Label htmlFor="reason">{labels.reason}</Label><Input id="reason" value={reason} maxLength={500} onChange={event => setReason(event.target.value)} /></div>}
                    {failed && <Alert>{labels.saveFailed}</Alert>}
                    <div className="flex gap-2">
                        <Button variant="ghost" onClick={() => navigate(`/group/${groupId}`)}>{t.common.cancel}</Button>
                        <Button className="flex-1" onClick={() => void save()} disabled={!description.trim() || !date || !splits || !ids.includes(paidBy) || submitting}>
                            {submitting ? labels.saving : edit ? labels.saveButton : labels.addButton}
                        </Button>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
