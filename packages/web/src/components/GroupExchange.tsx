import { useMemo, useRef, useState } from 'react';
import { Download, Share2, Upload } from 'lucide-react';
import type { GroupStateV3 } from '@fair-money/core';
import { useI18n } from '../i18n';
import { useApp } from '../context/AppContext';
import { BrowserFileDownload } from '../platform/BrowserFileDownload';
import { BrowserTextSharing } from '../platform/BrowserTextSharing';
import { readCsv } from '../platform/BrowserCsv';
import { statement, statementCsv } from '../utils/statement';
import { formatMoney } from '../utils/money';
import { parseSplitwise, previewSplitwise, type SplitwiseData } from '../utils/splitwise';
import { Alert } from './ui/alert';
import { Label } from './ui/label';
import { Input, Select, Textarea } from './ui/input';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';
import { ConfirmationAction } from './ConfirmationAction';

function SharePanel({ group }: { group: GroupStateV3 }) {
    const { t, locale } = useI18n();
    const text = t.groupDetail;
    const [message, setMessage] = useState('');
    const preview = statement(group, locale);
    const share = async () => {
        setMessage('');
        try {
            if (await new BrowserTextSharing().share(preview) === 'copied') setMessage(t.common.copied);
        } catch (error) {
            if (!(error instanceof Error && error.name === 'AbortError')) setMessage(text.copyFailed);
        }
    };
    const download = () => {
        setMessage('');
        try { new BrowserFileDownload().download('fair-money.csv', statementCsv(group), 'text/csv;charset=utf-8'); }
        catch { setMessage(text.csvFailed); }
    };
    return (
        <details>
            <summary className="cursor-pointer font-semibold">{text.shareTitle}</summary>
            <p className="my-3">{text.csvNotice}</p>
            <Label htmlFor="preview">{text.previewLabel}</Label>
            <Textarea id="preview" readOnly value={preview} />
            <div className="mt-2 flex flex-wrap gap-2">
                <Button onClick={() => void share()}><Share2 className="size-4" />{text.share}</Button>
                <Button variant="secondary" onClick={download}><Download className="size-4" />{text.downloadCsv}</Button>
            </div>
            {message && <p role="status">{message}</p>}
        </details>
    );
}

type Review = { data: SplitwiseData; newIds: string[]; ids: string[] };

function ImportPanel({ group, isCreator }: { group: GroupStateV3; isCreator: boolean }) {
    const { t: { groupDetail: text }, locale } = useI18n();
    const { applyChanges } = useApp();
    const people = Object.values(group.participants).filter(person => person.status !== 'disabled');
    const [review, setReview] = useState<Review>();
    const [choices, setChoices] = useState(new Map<number, boolean>());
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    const fileInput = useRef<HTMLInputElement>(null);
    const rows = useMemo(() => review ? previewSplitwise(review.data, review.ids, group) : [], [group, review]);
    const isSelected = (index: number, duplicate: boolean) => choices.get(index) ?? !duplicate;
    const selected = rows.filter(row => row.expense && isSelected(row.index, row.issue === 'duplicate'));
    const newPeople = review?.data.names.flatMap((displayName, i) => review.newIds[i] === review.ids[i]
        ? [{ type: 'ParticipantSlotCreated' as const, displayName, participantId: review.ids[i] }] : []) ?? [];
    const name = (id: string) => group.participants[id]?.displayName ?? newPeople.find(person => person.participantId === id)?.displayName;
    const load = async (file?: File) => {
        setReview(undefined);
        setChoices(new Map());
        setMessage('');
        if (!file) return;
        setBusy(true);
        try {
            const data = parseSplitwise(await readCsv(file));
            const ids = data.names.map(column => {
                const matches = people.filter(person => person.displayName.trim().toLowerCase() === column.toLowerCase());
                return matches.length === 1 ? matches[0].participantId : '';
            });
            setReview({ data, ids, newIds: data.names.map(() => crypto.randomUUID()) });
        } catch {
            if (fileInput.current) fileInput.current.value = '';
            setMessage(text.csvError);
        } finally { setBusy(false); }
    };
    const commit = async () => {
        if (!selected.length || busy) return;
        setBusy(true);
        setMessage('');
        try {
            await applyChanges(group, [...newPeople, ...selected.map(row => ({
                type: 'ExpenseCreated' as const, expenseId: crypto.randomUUID(), expense: row.expense!,
            }))]);
            setMessage(`${text.imported} · ${selected.length}`);
            setReview(undefined);
            if (fileInput.current) fileInput.current.value = '';
        } catch { setMessage(text.importFailed); }
        finally { setBusy(false); }
    };

    return (
        <details>
            <summary className="cursor-pointer font-semibold">{text.splitwise}</summary>
            <p className="my-3">{text.csvHelp}</p>
            <Label htmlFor="csv-file">{text.csvFile}</Label>
            <Input id="csv-file" ref={fileInput} type="file" accept=".csv,text/csv" className="w-full" disabled={busy}
                onChange={event => void load(event.target.files?.[0])} />
            {review && <fieldset className="mt-3 space-y-3" disabled={busy}>
                <legend>{text.mapping}</legend>
                <label className="block space-y-1">
                    <span>{locale === 'de' ? 'Zahlenformat der CSV-Datei' : 'CSV number format'}</span>
                    <Select value={review.data.numberFormat ?? ''} onChange={event => {
                        const numberFormat = event.target.value === 'de' ? 'de' : event.target.value === 'en' ? 'en' : undefined;
                        setReview({ ...review, data: { ...review.data, numberFormat } });
                        setChoices(new Map());
                    }}>
                        <option value="">{locale === 'de' ? 'Automatisch (mehrdeutige Beträge überspringen)' : 'Automatic (skip ambiguous amounts)'}</option>
                        <option value="de">1.234,56</option>
                        <option value="en">1,234.56</option>
                    </Select>
                </label>
                {review.data.names.map((column, i) => (
                    <label className="grid grid-cols-2 items-center gap-2" key={i}>
                        <span className="break-all">{i + 1} · {column}</span>
                        <Select value={review.ids[i]} onChange={event => {
                            const ids = review.ids.slice();
                            ids[i] = event.target.value;
                            setReview({ ...review, ids });
                            setChoices(new Map());
                        }}>
                            <option value="">{text.assign}</option>
                            {people.map(person => <option key={person.participantId} value={person.participantId}>{person.displayName}</option>)}
                            {isCreator && <option value={review.newIds[i]}>{text.newSlot} · {column}</option>}
                        </Select>
                    </label>
                ))}
                {!rows.length ? <Alert>{text.mapping}</Alert> : <>
                    <p>{text.review}</p>
                    <div className="max-h-96 space-y-2 overflow-auto">
                        {rows.map(({ index, description, expense, issue }) => (
                            <label key={index} className="flex items-start gap-2 rounded-lg border p-2">
                                <input type="checkbox" className="mt-1" disabled={!expense}
                                    checked={!!expense && isSelected(index, issue === 'duplicate')} onChange={event => setChoices(new Map(choices).set(index, event.target.checked))} />
                                <span className="min-w-0 break-words">
                                    <strong>{index + 1} · {description}</strong>
                                    {expense && <>
                                        <span className="block">{expense.expenseDate} · {expense.category} · {text.paidBy} {name(expense.paidBy)} · {formatMoney(BigInt(expense.amountMinorUnits), expense.currency, locale)}</span>
                                        <span className="block text-xs">{Object.entries(expense.splits).filter(([, n]) => n).map(([id, n]) =>
                                            name(id) + ' ' + formatMoney(BigInt(n), expense.currency, locale)).join(' · ')}</span>
                                    </>}
                                    {issue && <span className="block text-amber-900">{text[issue]}</span>}
                                </span>
                            </label>
                        ))}
                    </div>
                    <p>{text.selected} · {selected.length} / {rows.length}</p>
                    <ConfirmationAction onConfirm={commit} description={text.importConfirm}>
                        <Button disabled={!selected.length || busy}><Upload className="size-4" />{text.importAction}</Button>
                    </ConfirmationAction>
                </>}
            </fieldset>}
            {message && <p role="status" className="mt-3">{message}</p>}
        </details>
    );
}

export function GroupExchange({ group, isCreator }: { group: GroupStateV3; isCreator: boolean }) {
    return (
        <Card>
            <CardContent className="space-y-4 text-sm">
                <SharePanel group={group} />
                <ImportPanel group={group} isCreator={isCreator} />
            </CardContent>
        </Card>
    );
}
