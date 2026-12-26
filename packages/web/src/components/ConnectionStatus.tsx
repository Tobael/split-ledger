import { CloudCheck, CloudOff, RefreshCw, WifiOff } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useI18n } from '../i18n';

const indicators = {
    online: { icon: CloudCheck, colors: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
    syncing: { icon: RefreshCw, colors: 'border-amber-300 bg-amber-100 text-amber-900' },
    relayOffline: { icon: CloudOff, colors: 'border-amber-300 bg-amber-100 text-amber-900' },
    deviceOffline: { icon: WifiOff, colors: 'border-rule bg-sage text-ink' },
};

export function ConnectionStatus({ online }: { online: boolean }) {
    const { syncStatus } = useApp();
    const { t } = useI18n();
    const state = !online ? 'deviceOffline'
        : syncStatus === 'connected' ? 'online'
        : syncStatus === 'disconnected' ? 'relayOffline'
        : 'syncing';
    const { icon: Icon, colors } = indicators[state];

    return (
        <span role="status" className={`inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-full border px-1.5 text-xs font-semibold sm:gap-1.5 sm:px-2.5 ${colors}`}>
            <Icon aria-hidden="true" className={`size-4 ${state === 'syncing' ? 'motion-safe:animate-spin' : ''}`} />
            {t.connection[state]}
        </span>
    );
}
