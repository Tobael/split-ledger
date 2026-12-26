import { Link, useLocation } from 'react-router-dom';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useApp } from '../context/AppContext';
import { useI18n, supportedLocales, localeLabels } from '../i18n';

import { BrandLogo } from './Logo';
import { Footer } from './Footer';
import { ConnectionStatus } from './ConnectionStatus';
import { Alert } from '@/components/ui/alert';
import { Settings, UsersRound } from 'lucide-react';
import { BrowserConnectivity } from '../platform/BrowserConnectivity';

export function Layout({ children }: { children: ReactNode }) {
    const { isOnboarded, identity, persistenceWarning, syncStatus } = useApp();
    const { t, locale, setLocale } = useI18n();
    const location = useLocation();
    const connectivity = useMemo(() => new BrowserConnectivity(), []);
    const [online, setOnline] = useState(() => connectivity.isOnline());

    useEffect(() => connectivity.subscribe(setOnline), [connectivity]);

    const storageWarning = persistenceWarning ? (
        <Alert className="border-red-700/15 bg-red-50 text-red-950">
            {persistenceWarning}
        </Alert>
    ) : null;
    const relayUnavailable = syncStatus === 'disconnected' || syncStatus === 'reconnecting';
    const connectionWarning = !online || relayUnavailable ? (
        <Alert role="status">
            {!online ? t.connection.offline : t.connection.relayUnavailable}
        </Alert>
    ) : null;

    if (!isOnboarded) return <>{storageWarning}{children}</>;

    const isActive = (path: string) =>
        location.pathname === path || location.pathname.startsWith(path + '/');

    return (
        <div className="flex min-h-dvh flex-col">
            {storageWarning}
            {connectionWarning}
            <nav className="sticky top-0 z-50 border-b border-rule bg-surface/95 px-3 py-2 backdrop-blur sm:px-6">
                <div className="mx-auto flex max-w-6xl items-center justify-between gap-1 sm:gap-3">
                    <div className="flex items-center">
                        <Link to="/dashboard" aria-label="Fair Money" className="flex items-center gap-2 font-bold text-ink">
                            <BrandLogo size={32} />
                            <span className="hidden sm:inline">Fair Money</span>
                        </Link>
                        <div className="ml-1.5 flex sm:ml-3">
                            <ConnectionStatus online={online} />
                        </div>
                    </div>
                    <div className="flex items-center gap-1">
                        <Link
                            to="/dashboard"
                            aria-label={t.nav.groups}
                            className={`flex h-9 items-center gap-2 rounded-lg px-2 sm:px-2.5 text-sm font-medium transition-colors ${isActive('/dashboard') ? 'bg-limewash text-ink' : 'text-muted hover:bg-sage'}`}
                        >
                            <UsersRound className="size-4" /><span className="hidden md:inline">{t.nav.groups}</span>
                        </Link>
                        <Link
                            to="/settings"
                            aria-label={t.settings.title}
                            title={identity?.displayName ?? t.settings.title}
                            className={`flex h-9 items-center gap-2 rounded-lg px-2 sm:px-2.5 text-sm font-medium transition-colors ${isActive('/settings') ? 'bg-limewash text-ink' : 'text-muted hover:bg-sage'}`}
                        >
                            <Settings className="size-4" /><span className="hidden max-w-48 truncate lg:inline">{identity?.displayName ?? t.settings.title}</span>
                        </Link>
                        {/* Compact language switcher in nav */}
                        <select
                            aria-label={t.settings.languageTitle}
                            value={locale}
                            onChange={e => setLocale(e.target.value as typeof locale)}
                            className="h-9 cursor-pointer rounded-lg border border-rule bg-transparent px-2 text-xs text-muted outline-none focus:ring-2 focus:ring-pine/75"
                        >
                            {supportedLocales.map(l => (
                                <option key={l} value={l}>
                                    {localeLabels[l]}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>
            </nav >
            <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>
            <Footer />
        </div >
    );
}
