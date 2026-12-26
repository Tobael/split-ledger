import { describe, expect, it, vi } from 'vitest';
import workerTemplate from '../../pwa/service-worker.js?raw';
import { BrowserInstallation } from './BrowserPwa';

type WorkerEvent = {
    source?: { postMessage: (data: unknown) => void };
    ports?: { postMessage: (data: unknown) => void }[];
    data?: { type: string; build?: string; recache?: boolean };
    request?: { url: string; method: string; mode: string };
    respondWith?: (response: Promise<unknown>) => void;
    waitUntil?: (operation: Promise<unknown>) => void;
};

function setupWorker() {
    const handlers = new Map<string, (event: WorkerEvent) => void>();
    const match = vi.fn(async () => 'cached shell');
    const fetch = vi.fn();
    const deleteCache = vi.fn(async () => true);
    const claim = vi.fn(async () => undefined);
    const skipWaiting = vi.fn(async () => undefined);
    const matchAll = vi.fn(async (): Promise<string[]> => []);
    const addAll = vi.fn(async () => undefined);
    const self = {
        skipWaiting,
        location: { origin: 'https://money.example' },
        clients: { claim, matchAll },
        addEventListener: (type: string, handler: (event: WorkerEvent) => void) => handlers.set(type, handler),
    };
    const caches = {
        open: async () => ({ match, addAll }),
        keys: async () => ['fair-money-app-previous', 'fair-money-app-current', 'unrelated'],
        delete: deleteCache,
    };
    const script = workerTemplate.replace('__BUILD_VERSION__', '"current"')
        .replace('__PRECACHE_FILES__', '["/index.html", "/assets/Settings-hash.js"]');
    new Function('self', 'caches', 'fetch', 'Request', script)(self, caches, fetch,
        class { url: string; constructor(url: string) { this.url = url; } });
    return { handlers, match, fetch, deleteCache, claim, skipWaiting, addAll, matchAll };
}

describe('PWA static application cache', () => {
    it('activates automatically only after the offline bundle is ready', async () => {
        const { handlers, addAll, skipWaiting } = setupWorker();
        const waitUntil = vi.fn();
        addAll.mockRejectedValueOnce(new Error('offline'));
        handlers.get('install')!({ waitUntil });
        await expect(waitUntil.mock.calls[0][0]).rejects.toThrow('offline');
        expect(skipWaiting).not.toHaveBeenCalled();
        handlers.get('install')!({ waitUntil });
        await waitUntil.mock.calls[1][0];
        expect(skipWaiting).toHaveBeenCalledOnce();
    });

    it('reports the active build to the requesting tab', () => {
        const postMessage = vi.fn();
        setupWorker().handlers.get('message')!({ data: { type: 'GET_APP_BUILD' }, source: { postMessage } });
        expect(postMessage).toHaveBeenCalledWith({ type: 'APP_BUILD', build: 'current' });
    });

    it('checks the requested build on manual activation', async () => {
        const { handlers, skipWaiting, addAll } = setupWorker();
        const waitUntil = vi.fn();
        const postMessage = vi.fn();
        const message = handlers.get('message')!;
        message({ data: { type: 'REFRESH_APPLICATION', build: 'wrong' }, ports: [{ postMessage }], waitUntil });
        await waitUntil.mock.calls[0][0];
        expect(skipWaiting).not.toHaveBeenCalled();
        expect(postMessage).toHaveBeenCalledWith({ error: true });
        message({ data: { type: 'REFRESH_APPLICATION', build: 'current' }, ports: [{ postMessage }], waitUntil });
        await waitUntil.mock.calls[1][0];
        expect(skipWaiting).toHaveBeenCalledOnce();
        expect(addAll).not.toHaveBeenCalled();
        expect(postMessage).toHaveBeenLastCalledWith({ build: 'current' });
    });

    it('retains the offline cache if the manual refresh fails', async () => {
        const { handlers, deleteCache, addAll, skipWaiting } = setupWorker();
        const waitUntil = vi.fn();
        const postMessage = vi.fn();
        addAll.mockRejectedValueOnce(new Error('offline'));
        handlers.get('message')!({ data: { type: 'REFRESH_APPLICATION', build: 'current', recache: true }, ports: [{ postMessage }], waitUntil });
        await waitUntil.mock.calls[0][0];
        expect(postMessage).toHaveBeenCalledWith({ error: true });
        expect(deleteCache).not.toHaveBeenCalled();
        expect(skipWaiting).not.toHaveBeenCalled();
    });

    it('keeps the previous bundle available for an open tab without serving the old shell', async () => {
        const { handlers, matchAll, deleteCache, match } = setupWorker();
        matchAll.mockResolvedValueOnce(['first']);
        const waitUntil = vi.fn();
        handlers.get('activate')!({ waitUntil });
        await waitUntil.mock.calls[0][0];
        expect(deleteCache).not.toHaveBeenCalled();
        const respondWith = vi.fn();
        handlers.get('fetch')!({ request: { url: 'https://money.example/assets/Settings-old.js', method: 'GET', mode: 'cors' }, respondWith });
        await respondWith.mock.calls[0][0];
        expect(match).toHaveBeenCalledWith('/assets/Settings-old.js');
    });

    it.each(['/join/abc', '/invite?token=abc', '/join?token=abc'])('opens %s using the same offline shell', async (path) => {
        const { handlers, match } = setupWorker();
        const respondWith = vi.fn();
        const url = 'https://money.example' + path + '#key=synthetic';
        handlers.get('fetch')!({ request: { url, method: 'GET', mode: 'navigate' }, respondWith });
        await respondWith.mock.calls[0][0];
        expect(match).toHaveBeenCalledExactlyOnceWith('/index.html');
    });

    it('serves invite navigation from the canonical shell and lazy route files offline', async () => {
        const { handlers, match, fetch } = setupWorker();
        const respondWith = vi.fn();
        const handle = handlers.get('fetch')!;
        handle({ request: { url: 'https://money.example/invite/synthetic#key=synthetic', method: 'GET', mode: 'navigate' }, respondWith });
        await expect(respondWith.mock.calls[0][0]).resolves.toBe('cached shell');
        expect(match).toHaveBeenLastCalledWith('/index.html');
        handle({ request: { url: 'https://money.example/assets/Settings-hash.js', method: 'GET', mode: 'cors' }, respondWith });
        await expect(respondWith.mock.calls[1][0]).resolves.toBe('cached shell');
        expect(match).toHaveBeenLastCalledWith('/assets/Settings-hash.js');
        expect(fetch).not.toHaveBeenCalled();
    });

    it.each([
        ['https://money.example/docs/', 'GET', 'navigate'],
        ['https://money.example/docs/de/', 'GET', 'navigate'],
        ['https://money.example/docs/assets/app-hash.js', 'GET', 'cors'],
        ['https://money.example/reload.html', 'GET', 'navigate'],
        ['https://money.example/version.json', 'GET', 'cors'],
        ['https://money.example/api/v3/health', 'GET', 'navigate'],
        ['https://relay.example/api/v3/health', 'GET', 'cors'],
        ['https://money.example/index.html?key=synthetic', 'GET', 'cors'],
        ['https://money.example/join', 'POST', 'navigate'],
    ])('leaves network and non-static requests alone: %s', (url, method, mode) => {
        const { handlers, match } = setupWorker();
        const respondWith = vi.fn();
        handlers.get('fetch')!({ request: { url, method, mode }, respondWith });
        expect(respondWith).not.toHaveBeenCalled();
        expect(match).not.toHaveBeenCalled();
    });

    it('only removes obsolete Fair Money app caches on activation', async () => {
        const { handlers, deleteCache, claim } = setupWorker();
        const waitUntil = vi.fn();
        handlers.get('activate')!({ waitUntil });
        await waitUntil.mock.calls[0][0];
        expect(deleteCache).toHaveBeenCalledExactlyOnceWith('fair-money-app-previous');
        expect(claim).toHaveBeenCalledOnce();
    });
});

describe('PWA installation promotion', () => {
    it.each(['android', 'ios'] as const)('shows a dismissible warning in embedded %s browsers', (platform) => {
        const events = new EventTarget();
        const installation = new BrowserInstallation(events, () => false, platform, true);
        const notify = vi.fn();
        installation.subscribe(notify);
        const event = new Event('beforeinstallprompt', { cancelable: true });
        events.dispatchEvent(event);
        expect(event.defaultPrevented).toBe(false);
        expect(installation.getStatus()).toBe('embedded');
        installation.continueHere();
        expect(notify).toHaveBeenCalledOnce();
        expect(installation.getStatus()).toBe('hidden');
        expect(new BrowserInstallation(events, () => true, platform, true).getStatus()).toBe('hidden');
    });

    it('retains the available prompt until a user initiates installation', async () => {
        const events = new EventTarget();
        const installation = new BrowserInstallation(events, () => false, 'android');
        const prompt = vi.fn(async () => ({ outcome: 'accepted' as const }));
        const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt });
        const notify = vi.fn();
        const unsubscribe = installation.subscribe(notify);

        expect(installation.getStatus()).toBe('manual');
        events.dispatchEvent(event);
        expect(event.defaultPrevented).toBe(true);
        expect(installation.getStatus()).toBe('prompt');
        unsubscribe();
        expect(prompt).not.toHaveBeenCalled();

        await installation.install();
        await installation.install();
        expect(prompt).toHaveBeenCalledOnce();
        expect(installation.getStatus()).toBe('installed');
    });

    it('keeps manual instructions available when installation is dismissed or fails', async () => {
        const events = new EventTarget();
        const installation = new BrowserInstallation(events, () => false, 'android');
        events.dispatchEvent(Object.assign(new Event('beforeinstallprompt'), {
            prompt: async () => ({ outcome: 'dismissed' as const }),
        }));
        await installation.install();
        expect(installation.getStatus()).toBe('manual');

        events.dispatchEvent(Object.assign(new Event('beforeinstallprompt'), {
            prompt: async () => { throw new Error('Unsupported'); },
        }));
        await installation.install();
        expect(installation.getStatus()).toBe('manual');
    });

    it('recognizes installation via the browser', async () => {
        const events = new EventTarget();
        const installation = new BrowserInstallation(events, () => false, 'android');
        const prompt = vi.fn();
        events.dispatchEvent(Object.assign(new Event('beforeinstallprompt'), { prompt }));
        events.dispatchEvent(new Event('appinstalled'));
        expect(installation.getStatus()).toBe('installed');
        await installation.install();
        expect(prompt).not.toHaveBeenCalled();
    });

    it.each([
        [null, false], ['ios', true], ['android', true],
    ] as const)('leaves native installation alone on %s with standalone=%s', (platform, standalone) => {
        const events = new EventTarget();
        const installation = new BrowserInstallation(events, () => standalone, platform);
        const event = new Event('beforeinstallprompt', { cancelable: true });
        events.dispatchEvent(event);
        expect(event.defaultPrevented).toBe(false);
        events.dispatchEvent(new Event('appinstalled'));
        expect(installation.getStatus()).toBe('hidden');
    });

    it('offers manual Home Screen instructions in an iOS browser', () => {
        const installation = new BrowserInstallation(new EventTarget(), () => false, 'ios');
        expect(installation.getStatus()).toBe('manual');
        expect(installation.platform).toBe('ios');
    });
});
