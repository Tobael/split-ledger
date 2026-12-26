import { useId, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { MAX_AMOUNT_MINOR_UNITS_V3, type GroupId, type GroupStateV3 } from '@fair-money/core';
import { useApp } from '../context/AppContext';
import { useI18n } from '../i18n';
import { paymentPlans } from '../utils/statement';
import { amountToMinorUnits } from '../utils/expense-splits';
import { decimal, formatMoney, precision } from '../utils/money';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Label } from './ui/label';
import { Input } from './ui/input';
import { ConfirmationAction } from './ConfirmationAction';

function PaymentEntry({ maximum, currency, recipient, busy, onRecord }: {
    maximum: number;
    currency: string;
    recipient: string;
    busy: boolean;
    onRecord: (amount: number) => Promise<void>;
}) {
    const { t: { groupDetail: text }, locale } = useI18n();
    const id = useId();
    const [value, setValue] = useState(() => decimal(Math.min(maximum, MAX_AMOUNT_MINOR_UNITS_V3), precision(currency)).replace('.', locale === 'de' ? ',' : '.'));
    const amount = amountToMinorUnits(value, precision(currency));
    const valid = amount > 0 && amount <= Math.min(maximum, MAX_AMOUNT_MINOR_UNITS_V3);
    const formatted = valid ? formatMoney(BigInt(amount), currency, locale) : '';
    return (
        <div className="mt-2 space-y-2">
            <div>
                <Label htmlFor={id}>{text.paymentAmount} ({currency})</Label>
                <Input id={id} inputMode="decimal" value={value} onChange={event => setValue(event.target.value)}
                    aria-invalid={!valid} disabled={busy} />
            </div>
            {!valid && <p role="alert" className="text-xs text-red-700">{text.paymentLimit}</p>}
            {valid && amount < maximum && <p className="text-xs">{text.remainingPayment} · {formatMoney(BigInt(maximum - amount), currency, locale)}</p>}
            <ConfirmationAction description={`${text.confirmSettleUp} ${recipient} · ${formatted}`}
                onConfirm={() => { if (valid && !busy) return onRecord(amount); }}>
                <Button variant="secondary" size="sm" className="w-full" disabled={busy || !valid}>{text.markAsPaid}</Button>
            </ConfirmationAction>
        </div>
    );
}

export function SettlementPanel({ state, myId }: { state: GroupStateV3; myId?: string }) {
    const { t: { groupDetail: text }, locale } = useI18n();
    const { createSettlementV3, applyChanges } = useApp();
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);
    const payments = Object.values(state.settlements).reverse();
    const concurrent = payments.some(payment => payment.concurrent);
    const currencies = paymentPlans(state).filter(plan => plan.entries.length);
    const name = (id: string) => state.participants[id]?.displayName ?? id;
    const run = async (action: () => Promise<void>) => {
        setBusy(true);
        setFailed(false);
        try {
            await action();
        } catch {
            setFailed(true);
        } finally {
            setBusy(false);
        }
    };

    return (
        <Card>
            <CardHeader><CardTitle>{text.balancesTitle}</CardTitle></CardHeader>
            <CardContent className="space-y-4 text-sm">
                {myId === state.creatorParticipantId && Object.values(state.participants).filter(person => person.status === 'disabled').map(person => (
                    <ConfirmationAction key={person.participantId} description={text.restoreHint}
                        onConfirm={() => run(() => applyChanges(state, [{ type: 'ParticipantSlotRestored', participantId: person.participantId }]))}>
                        <Button variant="secondary" disabled={busy}>{text.restoreSlot} · {person.displayName}</Button>
                    </ConfirmationAction>
                ))}
                {concurrent && <Alert>{text.concurrentPayments}</Alert>}
                {currencies.length === 0 && <p>{text.allSettled}</p>}
                {currencies.map(({ currency, entries, payments: suggestions }) => (
                        <section key={currency} className="space-y-2">
                            <strong>{currency}</strong>
                            {entries.map(([id, amount]) => (
                                <div key={id} className="flex flex-wrap justify-between gap-2">
                                    <span className="break-all">{name(id)}</span>
                                    <span className="font-medium">{formatMoney(BigInt(amount), currency, locale)}</span>
                                    {state.participants[id]?.status === 'disabled' && <Alert>{text.disabledBalance}</Alert>}
                                </div>
                            ))}
                            {suggestions.map(({ from, to, amount }) => (
                                <div key={`${from}:${to}:${amount}`} className="rounded-lg bg-sage p-3">
                                    <div className="flex flex-wrap items-center gap-1 break-all">
                                        {name(from)}<ArrowRight className="size-4" />{name(to)}
                                        <strong className="ml-auto">{formatMoney(BigInt(amount), currency, locale)}</strong>
                                    </div>
                                    {from === myId ? (
                                        <PaymentEntry maximum={amount} currency={currency} recipient={name(to)} busy={busy}
                                            onRecord={value => run(() => createSettlementV3(state.groupId as GroupId, from, to, value, currency))} />
                                    ) : <p className="mt-1 text-xs text-muted">
                                        {state.participants[from]?.status === 'unclaimed' ? text.invitePayer : text.payerMustSettle}
                                    </p>}
                                </div>
                            ))}
                        </section>
                ))}
                {busy && <p role="status">{text.settling}</p>}
                {failed && <Alert>{text.settlementFailed}</Alert>}
                {payments.length > 0 && (
                    <details open={concurrent}>
                        <summary className="cursor-pointer font-semibold">{text.paymentHistory} ({payments.length})</summary>
                        {payments.map(payment => (
                            <div key={payment.settlementId} className="mt-2 border-t pt-2">
                                <div className="flex flex-wrap items-center gap-1 break-all">
                                    {name(payment.from)}<ArrowRight className="size-4" />{name(payment.to)}
                                    <strong className="ml-auto">{formatMoney(BigInt(payment.amountMinorUnits), payment.currency, locale)}</strong>
                                </div>
                                <p className="text-xs text-muted">{new Date(payment.createdAt).toLocaleString(locale)}
                                    {payment.concurrent && <strong className="ml-2 text-amber-900">{text.parallelPayment}</strong>}
                                </p>
                                {payment.exceedsBalance && <p className="text-xs text-red-700">{locale === 'de' ? 'Überschreitet den offenen Saldo · nicht angerechnet' : 'Exceeds outstanding balance · not counted'}</p>}
                                {payment.voidedAt ? <p className="text-xs">{text.cancelled} · {new Date(payment.voidedAt).toLocaleString(locale)}</p>
                                    : payment.disputedAt ? <p className="text-xs text-red-700">{locale === 'de' ? 'Zahlung widersprochen' : 'Payment disputed'}</p>
                                    : payment.to === myId ? (
                                        <ConfirmationAction destructive description={locale === 'de' ? 'Dieser Zahlung widersprechen und den offenen Saldo wiederherstellen?' : 'Dispute this payment and restore the outstanding balance?'}
                                            onConfirm={() => run(() => applyChanges(state, [{ type: 'SettlementDisputed', paymentOperationId: payment.operationId }]))}>
                                            <Button variant="ghost" size="sm" disabled={busy}>{locale === 'de' ? 'Widersprechen' : 'Dispute'}</Button>
                                        </ConfirmationAction>
                                    ) : payment.from === myId && (
                                        <ConfirmationAction destructive description={text.cancelPaymentHint}
                                            onConfirm={() => run(() => applyChanges(state, [{ type: 'SettlementVoided', paymentOperationId: payment.operationId }]))}>
                                            <Button variant="ghost" size="sm" disabled={busy}>{text.cancelPayment}</Button>
                                        </ConfirmationAction>
                                    )}
                            </div>
                        ))}
                    </details>
                )}
            </CardContent>
        </Card>
    );
}
