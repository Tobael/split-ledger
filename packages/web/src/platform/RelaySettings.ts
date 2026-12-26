export interface RelaySettings {
    preferredRelayUrl(): string;
    savePreferredRelayUrl(value: string): { url: string; persisted: boolean };
    joinBaseUrl(): string;
}

export function normalizeRelayUrl(value: string): string {
    const url = new URL(value.trim());
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.username || url.password || url.hash) throw new Error('Unsupported relay URL');
    if (url.protocol !== 'wss:' && url.protocol !== 'https:' && !(loopback && (url.protocol === 'ws:' || url.protocol === 'http:'))) {
        throw new Error('Relay URL must use wss:// or https://');
    }
    url.protocol = url.protocol === 'https:' ? 'wss:' : url.protocol === 'http:' ? 'ws:' : url.protocol;
    if (url.pathname === '/' || url.pathname === '') url.pathname = '/ws/v3';
    return url.toString();
}
