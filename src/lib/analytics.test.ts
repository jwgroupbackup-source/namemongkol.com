import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ getSession: vi.fn(), onAuthStateChange: vi.fn() }));
vi.mock('@/utils/supabase', () => ({ supabase: { auth } }));
let listeners: Map<string, () => void>;
beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    listeners = new Map();
    auth.getSession.mockResolvedValue({ data: { session: null } });
    auth.onAuthStateChange.mockReset();
    vi.stubGlobal('window', { location: { pathname: '/wallpapers/day/monday' },
        addEventListener: (event: string, callback: () => void) => listeners.set(event, callback) });
    vi.stubGlobal('document', { referrer: 'https://www.google.com/', addEventListener: vi.fn() });
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: vi.fn() });
    vi.stubGlobal('navigator', { sendBeacon: vi.fn(() => false) });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }));
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
function sentEvents() {
    return vi.mocked(fetch).mock.calls.flatMap(([, options]) => JSON.parse(String(options?.body)).events);
}

it('collects view/detail at 100% and keeps different images/attempts inside the dedupe interval', async () => {
    const { trackEvent } = await import('./analytics');
    await trackEvent('wallpapers.page.view');
    await trackEvent('wallpapers.card.open_detail', { metadata: { wallpaper_id: 1 } });
    await trackEvent('wallpapers.card.open_detail', { metadata: { wallpaper_id: 2 } });
    await trackEvent('wallpapers.detail.download_click', { metadata: { download_attempt_id: 'one' } });
    await trackEvent('wallpapers.detail.download_click', { metadata: { download_attempt_id: 'two' } });
    await vi.advanceTimersByTimeAsync(1000);
    expect(sentEvents()).toHaveLength(5);
    expect(sentEvents().every((event: { metadata: { tracking_version: number } }) => event.metadata.tracking_version === 2)).toBe(true);
});

it('retains events with blocked storage and refreshes the cached identity after login', async () => {
    vi.stubGlobal('sessionStorage', { getItem: () => { throw new Error('Blocked'); }, setItem: () => { throw new Error('Blocked'); } });
    const { trackEvent } = await import('./analytics');
    await trackEvent('wallpapers.page.view');
    const update = auth.onAuthStateChange.mock.calls[0][0];
    update('SIGNED_IN', { user: { id: 'member-id' } });
    await trackEvent('wallpapers.download.auth_return', { metadata: { download_attempt_id: 'one' } });
    await vi.advanceTimersByTimeAsync(1000);
    expect(sentEvents()).toHaveLength(2);
    expect(sentEvents()[1].user_id).toBe('member-id');
    expect(sentEvents()[0].session_id).toBe(sentEvents()[1].session_id);
});

it('flushes every queued event during OAuth navigation', async () => {
    const { trackEvent } = await import('./analytics');
    for (let index = 0; index < 17; index++) {
        await trackEvent('wallpapers.download.auth_gate', { metadata: { download_attempt_id: `attempt-${index}` } });
    }
    listeners.get('pagehide')!();
    await vi.advanceTimersByTimeAsync(0);
    expect(sentEvents()).toHaveLength(17);
});

it('does not lose an in-flight batch when auth initialization stalls before OAuth navigation', async () => {
    auth.getSession.mockImplementation(() => new Promise(() => {}));
    const { trackEvent } = await import('./analytics');
    await trackEvent('wallpapers.page.view');
    await vi.advanceTimersByTimeAsync(1000);
    listeners.get('pagehide')!();
    expect(sentEvents()).toHaveLength(1);
});
