import { describe, expect, it } from 'vitest';
import { BrowserRelaySettings } from './BrowserRelaySettings';
import { normalizeRelayUrl } from './RelaySettings';

const location = { protocol: 'https:', host: 'money.example.org', origin: 'https://money.example.org' };

function memoryStorage(initial: string | null = null) {
    let value = initial;
    return { getItem: () => value, setItem: (_key: string, next: string) => { value = next; } };
}

describe('relay settings', () => {
    it('uses the default when preferences are blocked or invalid', () => {
        const blocked = () => { throw new Error('Storage disabled'); };
        const storage = { getItem: blocked, setItem: blocked };
        const settings = new BrowserRelaySettings(undefined, location, storage);
        expect(settings.preferredRelayUrl()).toBe('wss://money.example.org/ws/v3');
        expect(settings.savePreferredRelayUrl('https://self-hosted.example')).toEqual({
            url: 'wss://self-hosted.example/ws/v3', persisted: false,
        });
        expect(() => settings.savePreferredRelayUrl('invalid')).toThrow();
        const invalid = memoryStorage('ws://example.org');
        expect(new BrowserRelaySettings('https://relay.example.org', location, invalid).preferredRelayUrl()).toBe('wss://relay.example.org/ws/v3');
    });

    it.each(['wss://user@relay.example.org/ws/v3', 'wss://relay.example.org/ws/v3#fragment'])('rejects invalid WebSocket targets %s', (url) => {
        expect(() => normalizeRelayUrl(url)).toThrow();
    });

    it('uses and normalizes the configured relay', () => {
        expect(new BrowserRelaySettings('https://relay.example.org', location, memoryStorage()).preferredRelayUrl()).toBe('wss://relay.example.org/ws/v3');
    });

    it('persists a normalized preference', () => {
        const storage = memoryStorage();
        const settings = new BrowserRelaySettings(undefined, location, storage);
        expect(settings.savePreferredRelayUrl('https://self-hosted.example/ws/v3')).toEqual({
            url: 'wss://self-hosted.example/ws/v3', persisted: true,
        });
        expect(settings.preferredRelayUrl()).toBe('wss://self-hosted.example/ws/v3');
    });

    it('provides the web origin for invitation links', () => {
        expect(new BrowserRelaySettings(undefined, location, memoryStorage()).joinBaseUrl()).toBe(location.origin);
    });

    it('allows insecure relay URLs only on loopback', () => {
        expect(normalizeRelayUrl('http://localhost:8443')).toBe('ws://localhost:8443/ws/v3');
        expect(normalizeRelayUrl('ws://[::1]:8443')).toBe('ws://[::1]:8443/ws/v3');
        expect(() => normalizeRelayUrl('ws://relay.example.org/ws/v3')).toThrow();
    });
});
