import { useI18n } from '../i18n';
import type { identityImportErrorKey } from '../utils/identity-export';

export function IdentityImportMessage({ reason }: { reason: ReturnType<typeof identityImportErrorKey> }) {
    const { t } = useI18n();
    return t.settings[reason];
}
