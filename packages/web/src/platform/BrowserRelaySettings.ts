import { normalizeRelayUrl, type RelaySettings } from './RelaySettings';
import { browserPreferences, savePreference, type PreferenceStorage } from './BrowserPreferences';

const RELAY_PREFERENCE_KEY = 'fair-money-v3-preferred-relay';

export class BrowserRelaySettings implements RelaySettings {
    private readonly configuredRelayUrl: string | undefined;
    private readonly location: Pick<Location, 'protocol' | 'host' | 'origin'>;
    private readonly storage: PreferenceStorage;

    constructor(
        configuredRelayUrl: string | undefined,
        location: Pick<Location, 'protocol' | 'host' | 'origin'> = window.location,
        storage: PreferenceStorage = browserPreferences,
    ) {
        this.configuredRelayUrl = configuredRelayUrl;
        this.location = location;
        this.storage = storage;
    }

    preferredRelayUrl(): string {
        try {
            const stored = this.storage.getItem(RELAY_PREFERENCE_KEY);
            if (stored) return normalizeRelayUrl(stored);
        } catch {
            // Ignore inaccessible or malformed preferences.
        }
        return this.defaultRelayUrl();
    }

    savePreferredRelayUrl(value: string) {
        const url = normalizeRelayUrl(value);
        return { url, persisted: savePreference(this.storage, RELAY_PREFERENCE_KEY, url) };
    }

    joinBaseUrl(): string {
        return this.location.origin;
    }

    private defaultRelayUrl(): string {
        if (this.configuredRelayUrl) return normalizeRelayUrl(this.configuredRelayUrl);
        const protocol = this.location.protocol === 'https:' ? 'wss' : 'ws';
        return `${protocol}://${this.location.host}/ws/v3`;
    }
}
