/**
 * Analytics Tracking Utility — Central client-side event tracker.
 *
 * Usage:
 *   import { trackEvent } from '@/lib/analytics';
 *   trackEvent('home.hero.analyze_click');
 *
 * Auto-capture via data attributes (mounted by AnalyticsProvider):
 *   <button data-track="login.social.google">Login with Google</button>
 */

import { isAutomatedAnalyticsAgent } from './analyticsAgent';

const CLICK_SAMPLE_RATE = 0.15;
const DEDUPE_WINDOW_MS = 2000;
const BATCH_FLUSH_MS = 10_000;
const CRITICAL_FLUSH_MS = 1_000;
const MAX_BATCH_SIZE = 10;
const SHOP_PREFIX = 'funnel.shop.';
const ALWAYS_TRACK_KEYWORDS = [
    'analyze',
    'submit',
    'login',
    'signup',
    'topup',
    'payment',
    'organic',
    'funnel',
    'unlock',
    'deduct',
    'download',
];

// ---------------------------------------------------------------------------
// Session ID (anonymous fallback)
// ---------------------------------------------------------------------------
let _sessionId: string | null = null;
const _recentEvents = new Map<string, number>();
const _eventQueue: QueuedEvent[] = [];
const _pendingArticleViews = new Map<string, Promise<boolean>>();
let _flushTimer: ReturnType<typeof setTimeout> | null = null;
let _flushDeadline = 0;
let _lifecycleListenersAttached = false;
let _authListenerAttached = false;
let _cachedUserId: string | null = null;

interface AnalyticsEventPayload {
    event_name: 'click' | 'view';
    button_key: string;
    page_path: string;
    user_id: string | null;
    session_id: string;
    referrer: string;
    metadata: Record<string, unknown>;
}

interface QueuedEvent {
    payload: AnalyticsEventPayload;
    onStored?: (stored: boolean) => void;
}

function trackingDisabled(): boolean {
    if (process.env.NEXT_PUBLIC_CF_PREVIEW === '1' || process.env.NEXT_PUBLIC_CF_STAGING === '1') return true;
    if (typeof navigator === 'undefined') return true;
    const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
    return nav.doNotTrack === '1' || nav.globalPrivacyControl || isAutomatedAnalyticsAgent(nav.userAgent);
}

function referralSource() {
    // Internal searches can contain a name or phone number in the query.
    return typeof document === 'undefined' ? '' : document.referrer.split(/[?#]/, 1)[0].slice(0, 500);
}

function getSessionId(): string {
    if (_sessionId) return _sessionId;

    // Try to reuse from sessionStorage (persists across pages in same tab)
    if (typeof window !== 'undefined') {
        let stored: string | null = null;
        try { stored = sessionStorage.getItem('nm_sid'); } catch { /* Use the in-memory ID. */ }
        if (stored) {
            _sessionId = stored;
            return stored;
        }
        // Generate a simple random ID
        const id = `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
        _sessionId = id;
        try { sessionStorage.setItem('nm_sid', id); } catch { /* Tracking must work without storage. */ }
        return id;
    }
    return 'unknown';
}

function dispatchBatch(batch: QueuedEvent[], preferBeacon = false) {
    // A rejected article batch must not discard a product click or attach
    // the article's referrer and metadata to a shop request.
    const isShop = (item: QueuedEvent) => item.payload.button_key.toLowerCase().startsWith(SHOP_PREFIX);
    const shop = batch.filter(isShop);
    if (shop.length) void postAnalyticsBatch(shop, false, true);
    if (shop.length < batch.length) {
        void postAnalyticsBatch(shop.length ? batch.filter(item => !isShop(item)) : batch, preferBeacon, false);
    }
}

async function postAnalyticsBatch(batch: QueuedEvent[], preferBeacon: boolean, shop: boolean): Promise<void> {
    let stored = false;
    try {
        const events = batch.map(({ payload }) => payload.event_name === 'view'
            ? payload // An article read stays anonymous even after sign-in.
            : { ...payload, user_id: payload.user_id ?? _cachedUserId });
        const body = JSON.stringify({ events });
        const needsAck = batch.some(item => item.onStored);
        // Beacons cannot suppress the Referer or confirm an article read.
        if (preferBeacon && !needsAck && typeof navigator.sendBeacon === 'function'
            && navigator.sendBeacon('/api/analytics/ingest', new Blob([body], { type: 'application/json' }))) return;

        const response = await fetch('/api/analytics/ingest', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body,
            ...(shop ? { referrerPolicy: 'no-referrer' as const } : {}),
            keepalive: true,
        });
        if (needsAck && response.ok && response.status !== 204) {
            const result = await response.json();
            stored = result?.success === true && result.inserted === events.length;
        }
    } catch {
        // A lost response may already have been committed. Never replay this batch.
    } finally {
        for (const item of batch) item.onStored?.(stored);
    }
}

function flushEvents(): void {
    if (_flushTimer) clearTimeout(_flushTimer);
    _flushTimer = null;
    _flushDeadline = 0;
    if (_eventQueue.length === 0) return;
    const batch = _eventQueue.splice(0, MAX_BATCH_SIZE);
    // Auth initialization may wait on a token refresh. Never hold events outside
    // the queue while waiting for it: an OAuth navigation would lose that batch.
    dispatchBatch(batch);
    if (_eventQueue.length > 0) scheduleFlush(CRITICAL_FLUSH_MS);
}

function flushEventsBestEffort(): void {
    if (_flushTimer) clearTimeout(_flushTimer);
    _flushTimer = null;
    _flushDeadline = 0;
    while (_eventQueue.length > 0) {
        const batch = _eventQueue.splice(0, MAX_BATCH_SIZE);
        dispatchBatch(batch, true);
    }
}

function scheduleFlush(delay = BATCH_FLUSH_MS): void {
    if (typeof window === 'undefined') return;
    const deadline = Date.now() + delay;
    if (_flushTimer && _flushDeadline <= deadline) return;
    if (_flushTimer) clearTimeout(_flushTimer);
    _flushDeadline = deadline;
    _flushTimer = setTimeout(() => {
        void flushEvents();
    }, delay);
}

// Start with the root's deferred session work, or on the first tracked action
// if that happens sooner. An outbound click must never wait for authentication.
export function prepareAnalyticsIdentity(): void {
    if (typeof window === 'undefined' || _authListenerAttached || trackingDisabled()) return;
    _authListenerAttached = true;
    void import('@/utils/supabase').then(({ supabase }) => {
        supabase.auth.onAuthStateChange((_event, session) => {
            _cachedUserId = session?.user?.id ?? null;
        });
    }).catch(() => { /* Anonymous events still use the tab's session ID. */ });
}

function ensureLifecycleFlush(): void {
    if (typeof window === 'undefined' || _lifecycleListenersAttached) return;
    _lifecycleListenersAttached = true;
    window.addEventListener('pagehide', flushEventsBestEffort);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
            flushEventsBestEffort();
        }
    });
}

function enqueue(item: QueuedEvent, delay: number) {
    ensureLifecycleFlush();
    _eventQueue.push(item);
    if (_eventQueue.length >= MAX_BATCH_SIZE) flushEvents();
    else scheduleFlush(delay);
}

/** Share the in-flight write across remounts, then deduplicate per tab. */
export function trackArticleView(slug: string): Promise<boolean> {
    if (!slug || typeof window === 'undefined' || trackingDisabled()) return Promise.resolve(false);
    const key = `namemongkol:article-viewed:${slug}`;
    const pending = _pendingArticleViews.get(key);
    if (pending) return pending;
    try {
        if (sessionStorage.getItem(key)) return Promise.resolve(false);
    } catch { /* Storage can be unavailable in private browsing. */ }

    const request = new Promise<boolean>(resolve => {
        enqueue({
            payload: {
                event_name: 'view', button_key: 'articles.detail.view', page_path: `/articles/${slug}`,
                user_id: null, session_id: getSessionId(), referrer: referralSource(),
                metadata: { slug },
            },
            onStored: resolve,
        }, CRITICAL_FLUSH_MS);
    }).then(stored => {
        if (stored) {
            try { sessionStorage.setItem(key, '1'); } catch { /* Best effort. */ }
        }
        return stored;
    }).catch(() => false).finally(() => _pendingArticleViews.delete(key));
    _pendingArticleViews.set(key, request);
    return request;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export interface TrackEventOptions {
    /** Override auto-detected page path */
    pagePath?: string;
    /** Extra metadata (keep small — no PII) */
    metadata?: Record<string, unknown>;
}

/**
 * Track a user action event.
 *
 * @param buttonKey  Dot-notation key, e.g. "name_analysis.form.analyze"
 * @param options    Optional overrides
 */
export async function trackEvent(
    buttonKey: string,
    options: TrackEventOptions = {},
): Promise<void> {
    try {
        if (trackingDisabled()) return;
        const normalizedKey = buttonKey.toLowerCase();
        // The shop key already identifies the placement and product. Never attach form context.
        const isShop = normalizedKey.startsWith(SHOP_PREFIX);
        const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
        const pagePath = isShop ? pathname : options.pagePath ?? pathname;
        const referrer = isShop ? '' : referralSource();
        const metadata = isShop ? undefined : options.metadata;
        const isWallpaper = normalizedKey.startsWith('wallpapers.');
        const shouldAlwaysTrack = isWallpaper || ALWAYS_TRACK_KEYWORDS.some(keyword => normalizedKey.includes(keyword));
        const dedupeKey = `${pagePath}:${buttonKey}:${metadata?.download_attempt_id ?? ''}:${metadata?.wallpaper_id ?? ''}`;
        const now = Date.now();
        const lastTrackedAt = _recentEvents.get(dedupeKey) ?? 0;

        if (now - lastTrackedAt < DEDUPE_WINDOW_MS) {
            return;
        }

        if (!shouldAlwaysTrack && Math.random() > CLICK_SAMPLE_RATE) {
            return;
        }

        _recentEvents.set(dedupeKey, now);

        const payload = {
            event_name: 'click',
            button_key: buttonKey,
            page_path: pagePath,
            user_id: _cachedUserId,
            session_id: getSessionId(),
            referrer,
            metadata: isWallpaper
                ? { ...metadata, tracking_version: 2, client_occurred_at: now }
                : metadata ?? {},
        } satisfies AnalyticsEventPayload;

        prepareAnalyticsIdentity();
        enqueue({ payload }, isShop ? 0 : shouldAlwaysTrack ? CRITICAL_FLUSH_MS : BATCH_FLUSH_MS);
    } catch {
        // Silently fail
    }
}

// ---------------------------------------------------------------------------
// Auto-capture: delegated click listener for [data-track] elements
// ---------------------------------------------------------------------------
let _listenerAttached = false;

export function attachAutoCapture(): void {
    if (typeof window === 'undefined' || _listenerAttached) return;
    if (trackingDisabled()) return;
    _listenerAttached = true;

    function handleClick(e: MouseEvent) {
        const middle = e.type === 'auxclick';
        if (e.button !== (middle ? 1 : 0)) return;
        const target = (e.target as Element | null)?.closest?.<HTMLElement>('[data-track]');
        const buttonKey = target?.dataset.track;
        if (!buttonKey) return;
        // Middle-click opens a product in another tab. Context menus and other
        // auxiliary actions are not purchase intent.
        if (middle && (!target.matches('a[href]') || !/^funnel\.shop\.[a-z_]+\.\d+\.outbound$/.test(buttonKey))) return;

        // Optional: extra metadata from data-track-meta (JSON string)
        let metadata: Record<string, unknown> = {};
        const metaStr = target.dataset.trackMeta;
        if (metaStr) {
            try { metadata = JSON.parse(metaStr); } catch { /* ignore */ }
        }

        void trackEvent(buttonKey, { metadata });
    }

    document.addEventListener('click', handleClick, { capture: true, passive: true });
    document.addEventListener('auxclick', handleClick, { capture: true, passive: true });
}
