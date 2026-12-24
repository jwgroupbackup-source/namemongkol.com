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

it('batches an organic visit and its anonymous read once, and only marks the slug on acknowledgement', async () => {
    const { trackArticleView, trackEvent } = await import('./analytics');
    const key = 'namemongkol:article-viewed:abc';
    const storage = new Map<string, string>();
    vi.stubGlobal('sessionStorage', {
        getItem: (name: string) => storage.get(name),
        setItem: (name: string, value: string) => storage.set(name, value),
    });
    window.location.pathname = '/articles/abc';
    let acknowledge!: (res: Response) => void;
    vi.mocked(fetch).mockImplementationOnce(() => new Promise(resolve => { acknowledge = resolve; }));
    const read = trackArticleView('abc');
    await trackEvent('funnel.organic_landing', { metadata: { landingPath: '/articles/abc' } });
    await vi.dynamicImportSettled();
    auth.onAuthStateChange.mock.calls[0][0]('SIGNED_IN', { user: { id: 'member-a' } });
    await vi.advanceTimersByTimeAsync(1000);
    expect(fetch).toHaveBeenCalledOnce();
    expect(sentEvents()).toEqual([
        expect.objectContaining({ event_name: 'view', user_id: null, button_key: 'articles.detail.view',
            metadata: { slug: 'abc' }, page_path: '/articles/abc', session_id: storage.get('nm_sid') }),
        expect.objectContaining({ event_name: 'click', user_id: 'member-a', button_key: 'funnel.organic_landing',
            page_path: '/articles/abc', session_id: storage.get('nm_sid') }),
    ]);
    expect(storage.has(key)).toBe(false);
    expect(trackArticleView('abc')).toBe(read);
    acknowledge(Response.json({ success: true, inserted: 2 }));
    await expect(read).resolves.toBe(true);
    expect(storage.get(key)).toBe('1');
    await expect(trackArticleView('abc')).resolves.toBe(false);
    await vi.runAllTimersAsync();
    expect(fetch).toHaveBeenCalledOnce();
});

it('flushes a pending read once on early exit with an acknowledged keepalive, without loading auth', async () => {
    const { trackArticleView } = await import('./analytics');
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ success: true, inserted: 1 }));
    vi.mocked(navigator.sendBeacon).mockReturnValue(true);
    const read = trackArticleView('early');
    expect(trackArticleView('early')).toBe(read);
    listeners.get('pagehide')!();
    await expect(read).resolves.toBe(true);
    await vi.advanceTimersByTimeAsync(2000);
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledWith('/api/analytics/ingest', expect.objectContaining({ keepalive: true }));
    expect(navigator.sendBeacon).not.toHaveBeenCalled();
    expect(auth.onAuthStateChange).not.toHaveBeenCalled();
});

it.each([
    new Response(null, { status: 204 }), new Response('gateway', { status: 502 }),
    new Response('invalid response'), Response.json({ success: true, inserted: 0 }),
    new Error('Lost response'),
])('does not mark an unconfirmed read or automatically replay a failed batch (%#)', async result => {
    const { trackArticleView } = await import('./analytics');
    if (result instanceof Error) vi.mocked(fetch).mockRejectedValueOnce(result);
    else vi.mocked(fetch).mockResolvedValueOnce(result);
    const first = trackArticleView('retry');
    await vi.advanceTimersByTimeAsync(12000);
    await expect(first).resolves.toBe(false);
    expect(sessionStorage.setItem).not.toHaveBeenCalledWith('namemongkol:article-viewed:retry', '1');
    expect(fetch).toHaveBeenCalledOnce();
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ success: true, inserted: 1 }));
    const revisit = trackArticleView('retry');
    await vi.advanceTimersByTimeAsync(1000);
    await expect(revisit).resolves.toBe(true);
});

it.each([{ doNotTrack: '1' }, { globalPrivacyControl: true }, { userAgent: 'Googlebot' }])(
    'respects privacy and crawler exclusions before queueing an article landing (%#)', async prefs => {
        vi.stubGlobal('navigator', prefs);
        const { trackArticleView, trackEvent } = await import('./analytics');
        await expect(trackArticleView('private')).resolves.toBe(false);
        await trackEvent('funnel.organic_landing');
        await vi.advanceTimersByTimeAsync(2000);
        expect(fetch).not.toHaveBeenCalled();
        expect(sessionStorage.setItem).not.toHaveBeenCalled();
        expect(auth.onAuthStateChange).not.toHaveBeenCalled();
    });

it('dispatches a Shopee click independently of the article timer, referrer and insert result', async () => {
    const { trackEvent, trackArticleView } = await import('./analytics');
    vi.stubGlobal('document', { referrer: 'https://example.com/search?phone=private', addEventListener: vi.fn() });
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ success: true, inserted: 1 }))
        .mockResolvedValueOnce(new Response('Rejected', { status: 400 }));
    const view = trackArticleView('quick');
    await trackEvent('funnel.shop.home.20475868239.outbound');
    await vi.advanceTimersByTimeAsync(0);
    expect(fetch).toHaveBeenCalledWith('/api/analytics/ingest', expect.objectContaining({
        keepalive: true, referrerPolicy: 'no-referrer',
    }));
    expect(fetch).toHaveBeenCalledTimes(2);
    const shopBody = String(vi.mocked(fetch).mock.calls[0][1]?.body);
    expect(JSON.parse(shopBody).events).toEqual([expect.objectContaining({
        button_key: 'funnel.shop.home.20475868239.outbound', referrer: '', metadata: {},
    })]);
    expect(shopBody).not.toContain('example.com');
    expect(sentEvents()[1].referrer).toBe('https://example.com/search');
    await expect(view).resolves.toBe(false);
});

it('uses the deferred session for the first immediate product click and follows account changes', async () => {
    const { prepareAnalyticsIdentity, trackEvent } = await import('./analytics');
    prepareAnalyticsIdentity();
    await vi.dynamicImportSettled();
    const update = auth.onAuthStateChange.mock.calls[0][0];
    update('INITIAL_SESSION', { user: { id: 'member-a' } });
    await trackEvent('funnel.shop.catalog.1.outbound');
    await vi.advanceTimersByTimeAsync(0);
    update('SIGNED_OUT', null);
    await trackEvent('funnel.shop.catalog.2.outbound');
    await vi.advanceTimersByTimeAsync(0);
    update('SIGNED_IN', { user: { id: 'member-b' } });
    await trackEvent('funnel.shop.catalog.3.outbound');
    await vi.advanceTimersByTimeAsync(0);
    expect(auth.onAuthStateChange).toHaveBeenCalledOnce();
    expect(sentEvents().map(event => event.user_id)).toEqual(['member-a', null, 'member-b']);
});

it('skips crawler events before registering listeners, reading storage, or loading auth', async () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (compatible; meta-webindexer/1.1)' });
    const { attachAutoCapture, prepareAnalyticsIdentity, trackEvent } = await import('./analytics');
    attachAutoCapture();
    prepareAnalyticsIdentity();
    await trackEvent('funnel.organic_landing');
    await trackEvent('funnel.shop.home.20475868239.outbound');
    await vi.advanceTimersByTimeAsync(12_000);
    expect(document.addEventListener).not.toHaveBeenCalled();
    expect(sessionStorage.setItem).not.toHaveBeenCalled();
    expect(auth.onAuthStateChange).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
});

it('preserves all Shopee placement clicks in mobile social browsers', async () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (iPhone) Mobile/15E148 [FBAN/FBIOS]' });
    const { trackEvent } = await import('./analytics');
    await trackEvent('funnel.shop.home.20475868239.outbound');
    await trackEvent('funnel.shop.catalog.20475868239.outbound');
    await vi.advanceTimersByTimeAsync(1000);
    expect(fetch).toHaveBeenCalledOnce();
    expect(sentEvents()).toHaveLength(2);
});

it('captures early product opens once, including middle clicks, before auth or idle work', async () => {
    const { attachAutoCapture } = await import('./analytics');
    attachAutoCapture();
    attachAutoCapture();
    const calls = vi.mocked(document.addEventListener).mock.calls;
    const click = calls.find(([type]) => type === 'click')?.[1] as EventListener;
    const auxclick = calls.find(([type]) => type === 'auxclick')?.[1] as EventListener;
    expect(calls).toHaveLength(2);
    expect(auxclick).toBe(click);
    expect(auth.onAuthStateChange).not.toHaveBeenCalled();

    const product = 'funnel.shop.guide_birthday.28324900526.outbound';
    const second = 'funnel.shop.home.20475868239.outbound';
    const dispatch = (type: string, button: number, track: string, link = true) => {
        const card = { dataset: { track, trackMeta: '{"name":"private"}' }, matches: () => link };
        click({ type, button, target: { closest: () => card } } as unknown as MouseEvent);
    };
    dispatch('auxclick', 2, second);
    dispatch('click', 2, second);
    dispatch('auxclick', 1, 'funnel.shop.home.open');
    dispatch('auxclick', 1, 'login.form.submit');
    dispatch('auxclick', 1, second, false);
    expect(listeners.has('pagehide')).toBe(false);

    dispatch('auxclick', 1, product);
    dispatch('click', 0, product);
    dispatch('click', 0, second);
    listeners.get('pagehide')!();
    expect(sentEvents()).toEqual([product, second].map(button_key => expect.objectContaining({
        button_key, referrer: '', metadata: {},
    })));
    expect(navigator.sendBeacon).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(fetch).toHaveBeenCalledTimes(1);
});

it('keeps placement and product clicks distinct without collecting search or analysis inputs', async () => {
    const { trackEvent } = await import('./analytics');
    window.location.pathname = '/name-check';
    window.location.search = '?name=test-name';
    vi.stubGlobal('document', { referrer: 'https://example.com/search?phone=test-phone', addEventListener: vi.fn() });
    const first = 'funnel.shop.name_check.2851987696.outbound';
    const second = 'funnel.shop.name_check.28324900526.outbound';
    const otherPlacement = 'funnel.shop.search.2851987696.outbound';
    await trackEvent(first, { pagePath: '/name-check?name=test-name', metadata: { phone: 'test-phone' } });
    await trackEvent(first);
    await trackEvent(second);
    await trackEvent(otherPlacement);
    await vi.advanceTimersByTimeAsync(1000);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith('/api/analytics/ingest', expect.objectContaining({ referrerPolicy: 'no-referrer' }));
    expect(sentEvents()).toEqual([first, second, otherPlacement].map(button_key => expect.objectContaining({
        button_key, page_path: '/name-check', referrer: '', metadata: {},
    })));
});

it('flushes shop clicks without a Referer and keeps organic attribution in its own request', async () => {
    const { trackEvent } = await import('./analytics');
    vi.mocked(navigator.sendBeacon).mockReturnValue(true);
    await trackEvent('funnel.shop.phone.open');
    await trackEvent('funnel.organic_landing', { pagePath: '/search', metadata: { landingPath: '/search' } });
    listeners.get('pagehide')!();
    await vi.advanceTimersByTimeAsync(1000);
    expect(navigator.sendBeacon).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith('/api/analytics/ingest', expect.objectContaining({
        keepalive: true, referrerPolicy: 'no-referrer',
    }));
    expect(sentEvents()).toEqual([expect.objectContaining({ button_key: 'funnel.shop.phone.open', referrer: '' })]);
    const beacon = vi.mocked(navigator.sendBeacon).mock.calls[0][1] as Blob;
    expect(JSON.parse(await beacon.text()).events).toEqual([
        expect.objectContaining({ page_path: '/search', referrer: 'https://www.google.com/', metadata: { landingPath: '/search' } }),
    ]);

    await trackEvent('wallpapers.page.view');
    listeners.get('pagehide')!();
    expect(navigator.sendBeacon).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenCalledTimes(1);
});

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
    await vi.dynamicImportSettled();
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
