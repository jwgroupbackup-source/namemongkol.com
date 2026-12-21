import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { GET, revalidate } from './route';
import { GET as legacyGET, revalidate as legacyRevalidate } from '../public/stats/route';
import { getCachedSearchStats } from '@/lib/publicStats';

const mocks = vi.hoisted(() => ({
    cache: vi.fn((fetcher: () => Promise<unknown>) => fetcher),
    from: vi.fn(),
}));

vi.mock('next/cache', () => ({ unstable_cache: mocks.cache }));
vi.mock('@supabase/supabase-js', () => ({
    createClient: () => ({ from: mocks.from }),
}));

beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'fake-key');
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-21T09:05:00.000Z'));
    mocks.from.mockReset().mockImplementation((table: string) => ({
        select: (field: string) => ({
            count: 100,
            limit: () => ({ neq: () => ({ count: 88 }) }),
            eq: () => ({ data: [{ rating: 5 }, { rating: 4 }] }),
            gte: (_column: string, from: string) => {
                if (table === 'analysis_results') {
                    expect(from).toBe('2026-12-14T09:05:00.000Z');
                    return { count: 31 };
                }
                if (field === 'session_id') {
                    expect(from).toBe('2026-12-21T09:00:00.000Z');
                    return { data: [{ session_id: 'one' }, { session_id: 'one' }, { session_id: 'two' }] };
                }
                return { data: [{ button_key: 'search.test' }] };
            },
        }),
    }));
});
afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });

describe('public statistics caching', () => {
    test.each([
        ['42703', 'column auspicious_names.publication_status does not exist', 100],
        ['42501', 'permission denied for publication_status', 0],
        ['42703', 'column name does not exist', 0],
    ] as const)('counts legacy names only for the missing publication column (%s, %s)', async (code, message, expected) => {
        const neq = vi.fn(() => ({ count: null, error: { code, message } }));
        const limit = vi.fn(() => ({ neq }));
        mocks.from.mockImplementationOnce(() => ({ select: () => ({ limit }) }));
        const result = await (await GET()).json();
        expect(limit).toHaveBeenCalledWith(1);
        expect(neq).toHaveBeenCalledWith('publication_status', 'hidden');
        expect(result.stats.totalNames).toBe(expected);
        expect(result.totals.names).toBe(expected);
    });

    test('keeps /search on its own hourly cache and reads only rating and weekly activity', async () => {
        expect(mocks.cache).toHaveBeenCalledWith(expect.any(Function), ['public-search-stats:v1'], { revalidate: 3600 });
        expect(await getCachedSearchStats()).toEqual({
            success: true,
            stats: { avgRating: 4.5, reviewCount: 2, weeklyAnalyses: 31 },
        });
        expect(mocks.from.mock.calls.map(([table]) => table)).toEqual(['analysis_results', 'reviews']);
    });

    test('shares the five-minute snapshot with both routes and reports the actual observation time', async () => {
        expect([revalidate, legacyRevalidate]).toEqual([300, 300]);
        expect(mocks.cache).toHaveBeenCalledWith(expect.any(Function), ['public-aggregate-stats:v5'], {
            revalidate: 300, tags: ['public-stats', 'public-live-stats'],
        });
        for (const getStats of [GET, legacyGET]) {
            const response = await getStats();
            expect(response.headers.get('Cache-Control')).toBe('public, s-maxage=300, stale-while-revalidate=300');
            expect(await response.json()).toMatchObject({
                success: true, onlineNow: 2, ts: '2026-12-21T09:05:00.000Z',
                counts: { analysis: 1 },
                totals: { names: 88, members: 100 },
                stats: { avgRating: 4.5, reviewCount: 2, weeklyAnalyses: 31 },
            });
        }
    });

    test('does not tell the CDN to serve fallback zeros as a successful live snapshot', async () => {
        vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
        const response = await GET();
        expect(response.headers.get('Cache-Control')).toBe('no-store');
        expect(await response.json()).toMatchObject({ success: false, onlineNow: 0 });
        expect(mocks.from).not.toHaveBeenCalled();
    });
});
