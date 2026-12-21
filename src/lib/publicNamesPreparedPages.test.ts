import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const state = vi.hoisted(() => ({
    cache: new Map<string, unknown>(), count: true, active: 0, maxActive: 0, pages: [] as number[],
    pageLookups: 0, hideFirst: false, offline: false,
}));
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ unstable_cache: (fn: (...args: unknown[]) => Promise<unknown>) => async (...args: unknown[]) => {
    const key = JSON.stringify(args);
    if (args.length > 0) state.pageLookups++;
    if (!state.cache.has(key)) state.cache.set(key, await fn(...args));
    return state.cache.get(key);
} }));
vi.mock('@/utils/nameAnalysis', async importOriginal => {
    const actual = await importOriginal<typeof import('@/utils/nameAnalysis')>();
    return { ...actual, analyzeName: vi.fn(actual.analyzeName) };
});
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ from: () => ({ select: () => ({ order: () => ({
    range: async (from: number, to: number) => {
        state.pages.push(from);
        state.maxActive = Math.max(state.maxActive, ++state.active);
        await new Promise(resolve => setTimeout(resolve, 0));
        state.active--;
        if (state.offline) return { data: null, error: { message: 'offline' } };
        return {
            data: Array.from({ length: 2305 }, (_, index) => ({
                name: `กมล${index}`, gender: 'neutral', meaning: 'ใจ', meaning_status: 'approved',
                publication_status: state.hideFirst && index === 0 ? 'hidden' : 'published',
            })).slice(from, to + 1),
            error: null, count: state.count ? 2305 : undefined,
        };
    },
}) }) }) }) }));

import { fetchAllPublicNames, queryPublicNames } from './publicNames';
import { analyzeName } from '@/utils/nameAnalysis';

beforeEach(() => {
    state.cache.clear(); state.pages = []; state.count = true; state.active = 0; state.maxActive = 0;
    state.pageLookups = 0; state.hideFirst = false; state.offline = false;
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-only');
    vi.mocked(analyzeName).mockClear();
});

afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
});

test('reads remaining pages concurrently and reuses calculations across rotation seeds', async () => {
    const first = await queryPublicNames({ initial: 'ก', featuredSeed: 'first' });
    const calculations = vi.mocked(analyzeName).mock.calls.length;
    const second = await queryPublicNames({ initial: 'ก', featuredSeed: 'second' });
    await fetchAllPublicNames();
    expect(state.pageLookups).toBe(3);
    expect(state.pages).toEqual([0, 1000, 2000]);
    expect(state.maxActive).toBe(2);
    expect(calculations).toBe(2305);
    expect(analyzeName).toHaveBeenCalledTimes(calculations);
    expect(first.total).toBe(2305);
    expect(second.total).toBe(first.total);
    expect(second.data).toEqual(first.data);
    expect(second.summary).toEqual(first.summary);
    expect(second.featuredData).not.toEqual(first.featuredData);
    expect(new Set(second.featuredData.map(item => item.name)).size).toBe(10);
});

test('continues paging safely when an older database response omits the count', async () => {
    state.count = false;
    const result = await queryPublicNames({ initial: 'ก', page: 47, limit: 50 });
    expect(result.total).toBe(2305);
    expect(result.data).toHaveLength(5);
    expect(state.pages).toEqual([0, 1000, 2000]);
    expect(state.maxActive).toBe(1);
});

test('a tagged refresh drops hidden names even within the in-process lifetime', async () => {
    const before = await fetchAllPublicNames();
    expect(before.some(item => item.name === 'กมล0')).toBe(true);
    state.hideFirst = true;
    state.cache.clear();
    expect((await queryPublicNames({ initial: 'ก' })).total).toBe(2304);
    expect((await fetchAllPublicNames()).some(item => item.name === 'กมล0')).toBe(false);
});

test('withdrawal invalidates the already prepared reviewed catalog as well', async () => {
    const before = await queryPublicNames({ reviewedOnly: true, initial: 'ก' });
    expect(before.total).toBe(2305);
    state.hideFirst = true;
    state.cache.clear();
    const after = await queryPublicNames({ reviewedOnly: true, initial: 'ก' });
    expect(after.total).toBe(2304);
    expect(after.data.some(item => item.name === 'กมล0')).toBe(false);
});

test('expires local data and shares one reload across concurrent API requests', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(100_000);
    const first = await fetchAllPublicNames();
    now.mockReturnValue(3_699_999);
    expect(await fetchAllPublicNames()).toBe(first);
    now.mockReturnValue(3_700_000);
    const [a, b] = await Promise.all([fetchAllPublicNames(), fetchAllPublicNames()]);
    expect(a).not.toBe(first);
    expect(a).toBe(b);
    expect(state.pageLookups).toBe(6);
    expect(state.pages).toEqual([0, 1000, 2000]);
});

test('never holds a fallback snapshot after a transient outage', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    state.offline = true;
    expect((await queryPublicNames()).dataSource).toBe('fallback');
    state.offline = false;
    expect((await queryPublicNames({ initial: 'ก' })).total).toBe(2305);
});
