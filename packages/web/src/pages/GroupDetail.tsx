import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate, useLocation } from 'react-router-dom';
import { useApp, type InviteLink } from '../context/AppContext';
import { useI18n } from '../i18n';
import {
    type GroupId,
    type GroupStateV3,
    hasOpenBalance,
} from '@fair-money/core';
import { ArrowLeft, Check, Clock3, Link2, Pencil, Plus, RotateCcw, ShieldX, Trash2, UserMinus, UserPlus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { SettlementPanel } from '../components/SettlementPanel';
import { GroupExchange } from '../components/GroupExchange';
import { ExpenseList } from '../components/ExpenseList';
import { InviteCopy } from '../components/InviteCopy';
import { ConfirmationAction } from '../components/ConfirmationAction';
import { Alert } from '@/components/ui/alert';
import { BrowserGuidance } from '../components/BrowserGuidance';
import { applicationHomeUrl } from '../platform/BrowserPwa';

export function GroupDetail() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const location = useLocation();
    const { getGroupStateV3, deleteGroup, lastUpdate, groupsWaitingForHistory } = useApp();
    const { t } = useI18n();
    const groupId = id as GroupId;
    const [loaded, setLoaded] = useState<{ groupId: GroupId; state: GroupStateV3 | null | 'error' }>();

    useEffect(() => {
        let active = true;
        void getGroupStateV3(groupId).then(
            (state) => { if (active) setLoaded({ groupId, state }); },
            () => { if (active) setLoaded({ groupId, state: 'error' }); },
        );
        return () => { active = false; };
    }, [getGroupStateV3, groupId, lastUpdate]);

    const handleDeleteGroup = async () => {
        try {
            await deleteGroup(groupId);
            navigate('/dashboard');
        } catch (error) {
            console.error('Failed to delete group', error);
        }
    };

    if (!loaded || loaded.groupId !== groupId) {
        return <div className="p-8 text-muted">{t.common.loading}</div>;
    }

    const { state } = loaded;
    if (state === 'error' && !groupsWaitingForHistory.has(groupId)) {
        return <Alert role="alert">{t.groupDetail.loadFailed}</Alert>;
    }

    if (!state || state === 'error') {
        const waitingForHistory = groupsWaitingForHistory.has(groupId);
        return (
            <Card className="mx-auto max-w-lg animate-fade-in text-center" role="status">
                <CardContent className="flex flex-col items-center gap-4 py-8">
                <div className="flex size-12 items-center justify-center rounded-full bg-limewash text-ink">{waitingForHistory ? <Clock3 className="size-6" /> : <ShieldX className="size-6" />}</div>
                <h2 className="text-xl font-semibold">
                    {waitingForHistory ? t.groupDetail.waitingForMemberTitle : t.groupDetail.accessDeniedTitle}
                </h2>
                <p className="max-w-md text-sm text-muted">
                    {waitingForHistory ? t.groupDetail.waitingForMemberText : t.groupDetail.accessDeniedText}
                </p>
                <Button asChild variant="secondary"><Link to="/dashboard"><ArrowLeft className="size-4" />{t.groupDetail.backToGroups}</Link></Button>
                </CardContent>
            </Card>
        );
    }

    return <>
        {location.state?.fromInvite === true && (
            <Card className="mb-5 space-y-4 border-pine/50">
                <div className="flex items-start gap-3" role="status">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-limewash text-ink"><Check className="size-5" /></div>
                    <div className="space-y-1">
                        <h2 className="text-lg font-semibold text-ink">{t.joinGroup.joinedTitle}</h2>
                        <p className="text-sm text-muted">{t.dashboard.returnHint} <Link to="/" className="break-all font-medium text-ink underline underline-offset-2">{applicationHomeUrl()}</Link>. {t.dashboard.inviteHint}</p>
                    </div>
                </div>
                <BrowserGuidance />
                <Button variant="secondary" size="sm" onClick={() => navigate(location.pathname, { replace: true, state: null })}>{t.joinGroup.understood}</Button>
            </Card>
        )}
        {groupsWaitingForHistory.has(groupId) && <Alert role="status" className="mb-4">
            <strong>{t.groupDetail.waitingForMemberTitle}</strong>
            <p>{t.groupDetail.waitingForMemberText}</p>
        </Alert>}
        <ProtocolV3GroupDetail key={state.groupId} state={state} onDelete={handleDeleteGroup} />
    </>;
}

function ProtocolV3GroupDetail({ state, onDelete }: { state: GroupStateV3; onDelete: () => Promise<void> }) {
    const { t, locale } = useI18n();
    const {
        identity, createParticipantSlotV3, issueInviteV3, revokeOpenInvitesV3,
        renameParticipantV3, disableParticipantV3, resetParticipantV3,
    } = useApp();
    const groupId = state.groupId as GroupId;
    const [participantName, setParticipantName] = useState('');
    const [inviteLinks, setInviteLinks] = useState<Record<string, InviteLink>>({});
    const [participantBusy, setParticipantBusy] = useState(false);
    const [genericInviteLinks, setGenericInviteLinks] = useState<InviteLink[]>([]);
    const [editingParticipantId, setEditingParticipantId] = useState<string | null>(null);
    const [editedParticipantName, setEditedParticipantName] = useState('');
    const [participantError, setParticipantError] = useState('');
    const participants = Object.values(state.participants).filter(({ status }) => status !== 'disabled');
    const activeCapabilities = Object.values(state.capabilities).filter(({ status }) => status === 'active');
    const linkIsActive = (capabilityId: string) => !state.capabilities[capabilityId] || state.capabilities[capabilityId].status === 'active';
    const invitedParticipants = new Set(activeCapabilities.map(({ participantId }) => participantId));
    const activeGenericLinks = genericInviteLinks.filter(({ capabilityId }) => linkIsActive(capabilityId));
    const hasUnclaimedSlots = participants.some(({ status }) => status === 'unclaimed');
    const hasActiveOpenInvites = activeCapabilities.some(({ scope }) => scope !== 'targeted') || activeGenericLinks.length > 0;
    const creator = state.participants[state.creatorParticipantId];
    const isCreator = creator?.claimedRootPublicKey === identity?.rootKeyPair.publicKey;
    const myParticipant = participants.find(
        ({ claimedRootPublicKey }) => claimedRootPublicKey === identity?.rootKeyPair.publicKey,
    );

    const runParticipantAction = async (failureMessage: string, action: () => Promise<void>) => {
        if (participantBusy) return;
        setParticipantBusy(true);
        setParticipantError('');
        try {
            await action();
        } catch {
            setParticipantError(failureMessage);
        } finally {
            setParticipantBusy(false);
        }
    };

    const addParticipant = () => runParticipantAction(t.groupDetail.addParticipantFailed, async () => {
        if (!participantName.trim()) return;
        await createParticipantSlotV3(groupId, participantName);
        setParticipantName('');
    });

    const replaceInvite = (participantId: string) => runParticipantAction(t.groupDetail.inviteFailed, async () => {
        const link = await issueInviteV3(groupId, { scope: 'targeted', participantId });
        setInviteLinks((current) => ({ ...current, [participantId]: link }));
    });

    const createGenericInvite = () => runParticipantAction(t.groupDetail.inviteFailed, async () => {
        const link = await issueInviteV3(groupId, { scope: 'any-unclaimed-slot-reusable' });
        setGenericInviteLinks((current) => [...current, link]);
    });

    const revokeOpenInvites = () => runParticipantAction(t.groupDetail.revokeOpenInvitesFailed, async () => {
        await revokeOpenInvitesV3(groupId);
        setGenericInviteLinks([]);
    });

    const saveParticipantName = (participantId: string) => runParticipantAction(t.groupDetail.renameParticipantFailed, async () => {
        await renameParticipantV3(groupId, participantId, editedParticipantName);
        setEditingParticipantId(null);
    });

    const disableParticipant = (participantId: string) => runParticipantAction(
        t.groupDetail.disableParticipantFailed, () => disableParticipantV3(groupId, participantId),
    );

    const resetParticipant = (participantId: string) => runParticipantAction(
        t.groupDetail.resetParticipantFailed, () => resetParticipantV3(groupId, participantId),
    );

    return (
        <div className="animate-fade-in space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                    <Button asChild variant="ghost" size="sm" className="-ml-3 mb-1"><Link to="/dashboard"><ArrowLeft className="size-4" />{t.groupDetail.backToGroups}</Link></Button>
                    <h1 className="text-3xl leading-snug font-bold tracking-tight break-words text-ink">{state.groupName}</h1>
                    <p className="mt-1 text-sm text-muted">{participants.length} {participants.length === 1 ? t.common.member : t.common.members}</p>
                </div>
                <Button asChild className="w-full sm:w-auto"><Link to={`/group/${state.groupId}/expense`}><Plus className="size-4" />{t.groupDetail.addExpense}</Link></Button>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
                <Card>
                    <CardHeader><CardTitle>{t.groupDetail.membersTitle}</CardTitle></CardHeader>
                    <CardContent className="space-y-3">
                    {participants.map((participant) => {
                        const invite = inviteLinks[participant.participantId];
                        const link = invite && linkIsActive(invite.capabilityId) ? invite.url : null;
                        return (
                            <div key={participant.participantId} className="rounded-lg border border-rule p-3">
                                <div className="flex flex-wrap items-center gap-1">
                                    {editingParticipantId === participant.participantId ? (
                                        <div className="flex w-full items-end gap-1">
                                            <div className="min-w-0 flex-1">
                                                <Label htmlFor="rename-participant">{t.groupDetail.participantNameLabel}</Label>
                                                <Input id="rename-participant" autoFocus disabled={participantBusy} value={editedParticipantName} onChange={(event) => setEditedParticipantName(event.target.value)} />
                                            </div>
                                            <Button variant="ghost" size="icon" aria-label={t.common.cancel} disabled={participantBusy} onClick={() => setEditingParticipantId(null)}><X className="size-4" /></Button>
                                            <Button size="icon" title={t.groupDetail.saveParticipantName} aria-label={t.groupDetail.saveParticipantName} disabled={!editedParticipantName.trim() || participantBusy} onClick={() => void saveParticipantName(participant.participantId)}><Check className="size-4" /></Button>
                                        </div>
                                    ) : <div className="flex min-w-0 flex-1 flex-col items-start gap-1"><strong className="max-w-full break-words">{participant.displayName}</strong><span className={`shrink-0 rounded-full px-2 py-1 text-xs font-medium text-ink ${participant.status === 'claimed' ? 'bg-limewash' : 'bg-gold/35'}`}>{participant.status === 'claimed' ? t.groupDetail.participantClaimed : t.groupDetail.participantUnclaimed}</span></div>}
                                    {isCreator && editingParticipantId !== participant.participantId && (
                                        <div className="flex flex-wrap gap-0">
                                            <Button variant="ghost" size="icon" disabled={participantBusy} title={t.groupDetail.renameParticipant} aria-label={t.groupDetail.renameParticipant} onClick={() => {
                                                setEditingParticipantId(participant.participantId);
                                                setEditedParticipantName(participant.displayName);
                                            }}><Pencil className="size-4" /></Button>
                                            {participant.participantId !== state.creatorParticipantId && participant.status === 'claimed' && (
                                                <ConfirmationAction description={t.groupDetail.confirmResetParticipant} onConfirm={() => resetParticipant(participant.participantId)} destructive>
                                                    <Button variant="secondary" size="icon" title={t.groupDetail.resetParticipant} aria-label={t.groupDetail.resetParticipant} disabled={participantBusy}><RotateCcw className="size-4" /></Button>
                                                </ConfirmationAction>
                                            )}
                                            {participant.participantId !== state.creatorParticipantId && (
                                                <ConfirmationAction
                                                    blocked={hasOpenBalance(state.balances, participant.participantId) ? {
                                                        title: t.groupDetail.blockedTitle, message: t.groupDetail.openBalance,
                                                    } : undefined}
                                                    description={t.groupDetail.confirmDisableParticipant} onConfirm={() => disableParticipant(participant.participantId)} destructive>
                                                    <Button variant="ghost" className="text-red-700 hover:bg-red-50 hover:text-red-800" size="icon" title={t.groupDetail.disableParticipant} aria-label={t.groupDetail.disableParticipant} disabled={participantBusy}><UserMinus className="size-4" /></Button>
                                                </ConfirmationAction>
                                            )}
                                        </div>
                                    )}
                                </div>
                                {isCreator && participant.status === 'unclaimed' && (
                                    <div className="mt-2 flex flex-col gap-2">
                                        {invitedParticipants.has(participant.participantId) || link ? (
                                            <ConfirmationAction description={t.groupDetail.confirmReplaceInvite} onConfirm={() => replaceInvite(participant.participantId)}>
                                                <Button variant="secondary" size="sm" className="w-full sm:w-auto" disabled={participantBusy}><Link2 className="size-4" />{t.groupDetail.replaceInviteForParticipant}</Button>
                                            </ConfirmationAction>
                                        ) : (
                                            <Button variant="secondary" size="sm" className="w-full sm:w-auto" disabled={participantBusy} onClick={() => void replaceInvite(participant.participantId)}><Link2 className="size-4" />{t.groupDetail.createInviteForParticipant}</Button>
                                        )}
                                        {link && <InviteCopy link={link} field="always" />}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                    {state.keyRotation?.pending && <Alert role="status">
                        {locale === 'de' ? 'Schreibrechte wurden entzogen. Der Gruppenschlüssel und der Relay-Zugang werden gewechselt, sobald alle verbleibenden Mitglieder öffentliche Schlüssel für den Schlüsselaustausch veröffentlicht haben.' : 'Write access has been revoked. The group key and relay access will rotate when all remaining members have published key-agreement credentials.'}
                        {isCreator && state.keyRotation.ready && state.keyRotation.coordinatorDevicePublicKey && <p className="mt-1">
                            {locale === 'de' ? 'Koordinierendes Gerät' : 'Coordinating device'} · {state.devices[state.keyRotation.coordinatorDevicePublicKey]?.deviceName}
                        </p>}
                    </Alert>}
                    {participantError && <p role="alert" className="text-sm text-red-700">{participantError}</p>}
                    {isCreator && (
                        <div className="border-t border-rule pt-3">
                            <Label htmlFor="participant-name">{t.groupDetail.participantNameLabel}</Label>
                            <div className="flex gap-2">
                                <Input id="participant-name" disabled={participantBusy} value={participantName} onChange={(event) => setParticipantName(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void addParticipant(); }} />
                                <Button className="shrink-0" disabled={!participantName.trim() || participantBusy} onClick={() => void addParticipant()} aria-label={t.groupDetail.addParticipant} title={t.groupDetail.addParticipant}>
                                    <UserPlus className="size-4" /><span className="hidden sm:inline">{t.groupDetail.addParticipant}</span>
                                </Button>
                            </div>
                            {(hasUnclaimedSlots || hasActiveOpenInvites) && (
                                <div className="mt-3 space-y-2">
                                    <p className="text-sm text-muted">{t.groupDetail.genericInviteHelp}</p>
                                    {hasUnclaimedSlots ? (
                                        <Button variant="secondary" size="sm" className="w-full sm:w-auto" disabled={participantBusy} onClick={() => void createGenericInvite()}>
                                            <Link2 className="size-4" />{t.groupDetail.createGenericInvite}
                                        </Button>
                                    ) : <p className="text-xs text-muted">{t.groupDetail.openInviteGroupFull}</p>}
                                    {activeGenericLinks.map((link) => (
                                        <InviteCopy key={link.capabilityId} link={link.url} field="always" />
                                    ))}
                                    {hasActiveOpenInvites && (
                                        <ConfirmationAction description={t.groupDetail.confirmRevokeOpenInvites} onConfirm={revokeOpenInvites} destructive>
                                            <Button variant="ghost" size="sm" disabled={participantBusy}>{t.groupDetail.revokeOpenInvites}</Button>
                                        </ConfirmationAction>
                                    )}
                                </div>
                            )}
                        </div>
                    )}
                    </CardContent>
                </Card>
                <SettlementPanel state={state} myId={myParticipant?.participantId} />
            </div>
            <ExpenseList group={state} />
            <GroupExchange key={state.groupId} group={state} isCreator={isCreator} />
            <ConfirmationAction description={t.groupDetail.confirmDelete} onConfirm={onDelete} destructive>
                <Button variant="ghost" className="w-full text-red-700 hover:bg-red-50 hover:text-red-800 sm:w-auto"><Trash2 className="size-4" />{t.groupDetail.deleteGroup}</Button>
            </ConfirmationAction>
        </div>
    );
}
