import type { Locale } from '../i18n';

export const repositoryUrl = 'https://github.com/Tobael/fair-money';

export function documentationUrl(locale: Locale) {
    return '/docs/' + (locale === 'de' ? 'de/' : '');
}
