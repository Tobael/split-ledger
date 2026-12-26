import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { InviteParseError, parseInviteV3 } from '@fair-money/core';
import { InviteJoinError, type InvitePreview } from '../utils/invite-claim';
import { IdentityFileImport } from '../components/IdentityFileImport';
import { BrowserGuidance } from '../components/BrowserGuidance';
import { useApp } from '../context/AppContext';
import { useI18n } from '../i18n';
import { browserLinkReceiver } from '../platform/BrowserLinkReceiver';
import { inviteReference, inviteTokenFromUrl } from '../platform/LinkReceiver';
import { ArrowLeft, LogIn } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function JoinGroup() {
    const { identity, prepareInviteV3, claimInviteV3 } = useApp();
    const { t, locale } = useI18n();
    const navigate = useNavigate();
    const [inviteLink, setInviteLink] = useState('');
    const [preview, setPreview] = useState<InvitePreview | null>(null);
    const [selectedParticipantId, setSelectedParticipantId] = useState('');
    const [pending, setPending] = useState<'syncing' | 'joining' | null>(null);
    const [error, setError] = useState('');
    const [importing, setImporting] = useState(false);
    const requestId = useRef<symbol | null>(null);
    const joining = pending !== null;
    let relayHost: string | undefined;
    try {
        relayHost = new URL(parseInviteV3(inviteReference(inviteLink.trim())).relayUrl).origin;
    } catch { /* The submission handler diagnoses incomplete or invalid links. */ }
    const [approvedRelay, setApprovedRelay] = useState('');


    const resetInvite = (link?: string) => {
        requestId.current = null;
        if (link !== undefined) setInviteLink(link);
        setPreview(null);
        setSelectedParticipantId('');
        setError('');
        setPending(null);
    };

    useEffect(() => {
        const receive = (url: string) => {
            if (inviteTokenFromUrl(url)) resetInvite(url);
        };
        const initialRequest = Symbol();
        requestId.current = initialRequest;
        void browserLinkReceiver.getInitialUrl().then((url) => {
            if (url && initialRequest === requestId.current) receive(url);
        });
        const unsubscribe = browserLinkReceiver.subscribe(receive);
        return () => {
            requestId.current = null;
            unsubscribe();
        };
    }, []);

    const loadOrClaim = async () => {
        const link = inviteReference(inviteLink.trim());
        if (relayHost && approvedRelay !== relayHost) return;
        if (!link || joining || (preview?.status === 'ready' && !selectedParticipantId)) return;
        const request = Symbol();
        requestId.current = request;
        setPending(preview ? 'joining' : 'syncing');
        setError('');
        try {
            if (!preview) {
                const prepared = await prepareInviteV3(link);
                if (request !== requestId.current) return;
                setPreview(prepared);
                setSelectedParticipantId(prepared.status === 'ready' && prepared.participants.length === 1
                    ? prepared.participants[0].participantId : '');
                return;
            }
            const groupId = await claimInviteV3(link, selectedParticipantId || undefined);
            if (request !== requestId.current) return;
            navigate(`/group/${groupId}`, { replace: true, state: { fromInvite: true } });
        } catch (caught) {
            if (request !== requestId.current) return;
            setPreview(null);
            setSelectedParticipantId('');
            if (caught instanceof InviteParseError) {
                setError(caught.reason === 'missing-key' ? t.joinGroup.missingInviteKey
                    : caught.reason === 'unsupported-version' ? t.joinGroup.unsupportedInviteVersion : t.joinGroup.invalidInvite);
            } else if (caught instanceof InviteJoinError) {
                setError(t.joinGroup[caught.reason]);
            } else {
                setError(t.joinGroup.joinFailed);
            }
        } finally {
            if (request === requestId.current) setPending(null);
        }
    };

    if (importing) return <div className="mx-auto max-w-lg space-y-3">
        <Alert>{t.settings.importWarning}</Alert>
        <IdentityFileImport onCancel={() => setImporting(false)} onImported={() => {
            setImporting(false);
            resetInvite();
        }} />
    </div>;

    let action = t.joinGroup.loadInvite;
    if (preview) action = preview.status === 'already-member' ? t.joinGroup.openGroup
        : t.joinGroup.joinButton;
    if (pending) action = t.joinGroup[pending];

    return (
        <div className="mx-auto max-w-lg">
            <Card className="animate-fade-in">
                <CardHeader>
                    <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-limewash"><LogIn className="size-5" /></div>
                    <CardTitle className="text-2xl normal-case tracking-normal text-ink">{t.joinGroup.title}</CardTitle>
                    <CardDescription>{t.joinGroup.subtitle}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                <div>
                    <Label htmlFor="invite-link">{t.joinGroup.inviteLabel}</Label>
                    <Input
                        id="invite-link"
                        type="text"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        value={inviteLink}
                        onChange={(event) => resetInvite(event.target.value)}
                        disabled={joining}
                    />
                    <BrowserGuidance joinForm inviteLink={inviteLink} />
                </div>
                {relayHost && <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" className="mt-1" checked={approvedRelay === relayHost}
                        onChange={event => setApprovedRelay(event.target.checked ? relayHost! : '')} />
                    <span>{locale === 'de' ? 'Ich vertraue diesem Relay und möchte eine Verbindung herstellen.' : 'I trust this relay and want to connect.'}<br /><strong className="break-all">{relayHost}</strong></span>
                </label>}
                <div className="rounded-lg bg-sage p-3 text-sm">
                    <p>{t.joinGroup.currentIdentity} <strong>{identity?.displayName}</strong></p>
                    <p className="mt-1 text-xs text-muted">{t.joinGroup.identityHint}</p>
                    <Button variant="ghost" size="sm" disabled={joining} onClick={() => setImporting(true)}>{t.settings.importButton}</Button>
                </div>

                {preview && <p className="text-sm font-semibold">{preview.groupName}</p>}
                {preview?.status === 'already-member' && (
                    <Alert>{t.joinGroup.alreadyMember} <strong>{preview.participant.displayName}</strong></Alert>
                )}
                {preview?.status === 'ready' && preview.participants.length === 1 && (
                    <div>
                        <Label>{t.joinGroup.invitedAs}</Label>
                        <div className="rounded-lg bg-sage px-3 py-2 font-medium">{preview.participants[0].displayName}</div>
                    </div>
                )}
                {preview?.status === 'ready' && preview.participants.length > 1 && (
                    <div>
                        <Label htmlFor="participant-choice">{t.joinGroup.chooseParticipant}</Label>
                        <Select id="participant-choice" disabled={joining} value={selectedParticipantId} onChange={(event) => setSelectedParticipantId(event.target.value)}>
                            <option value="">{t.joinGroup.chooseParticipantPlaceholder}</option>
                            {preview.participants.map((participant) => <option key={participant.participantId} value={participant.participantId}>{participant.displayName}</option>)}
                        </Select>
                    </div>
                )}

                {error && <Alert className="rounded-lg border border-red-200 bg-red-50 text-left text-red-700">{error}</Alert>}

                <div className="flex flex-col-reverse gap-2 sm:flex-row">
                    <Button variant="ghost" onClick={() => navigate('/dashboard')}><ArrowLeft className="size-4" />{t.common.cancel}</Button>
                    <Button
                        className="flex-1"
                        onClick={() => void loadOrClaim()}
                        disabled={!inviteLink.trim() || joining || Boolean(relayHost && approvedRelay !== relayHost) || Boolean(preview?.status === 'ready' && !selectedParticipantId)}
                    >
                        {action}
                    </Button>
                </div>
                </CardContent>
            </Card>
        </div>
    );
}
