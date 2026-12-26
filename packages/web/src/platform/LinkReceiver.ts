export type LinkHandler = (url: string) => void;

/** Platform boundary for browser navigation and invitation reception in the installed web app. */
export interface LinkReceiver {
    getInitialUrl(): Promise<string | null>;
    subscribe(handler: LinkHandler): () => void;
}

/** Extract an invite reference, preserving a browser-local fragment decryption key when present. */
export function inviteTokenFromUrl(input: string): string | null {
    try {
        const url = new URL(input);
        const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
        if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return null;
        const fragmentKey = new URLSearchParams(url.hash.slice(1)).get('key');
        const queryToken = url.searchParams.get('token');
        if (queryToken && (url.pathname === '/join' || url.pathname === '/invite')) {
            return fragmentKey && !queryToken.includes('#') ? `${queryToken}#key=${encodeURIComponent(fragmentKey)}` : queryToken;
        }

        const match = url.pathname.match(/^\/(?:invite|join)\/([^/]+)\/?$/);
        if (!match?.[1]) return null;
        const token = decodeURIComponent(match[1]);
        return fragmentKey ? `${token}#key=${encodeURIComponent(fragmentKey)}` : token;
    } catch {
        return null;
    }
}

/** Keep canonical URLs intact for core validation. Unwrap alternate browser routes only at submission. */
export function inviteReference(input: string): string {
    const token = inviteTokenFromUrl(input);
    if (!token || new URL(input).pathname.startsWith('/invite/')) return input;
    return token;
}
