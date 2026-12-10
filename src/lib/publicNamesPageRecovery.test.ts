import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const state = vi.hoisted(() => ({
    cache: new Map<string, unknown>(),
    rows: [] as Record<string, unknown>[],
    error: null as { message: string; code?: string } | null,
    failFrom: 0,
    missing: new Set<string>(),
    reads: [] as number[],
}));
vi.mock('server-only', () => ({}));
// Model Next's persistent result cache, rather than bypassing it in this test.
vi.mock('next/cache', () => ({ unstable_cache: (fn: (...args: unknown[]) => Promise<unknown>) => async (...args: unknown[]) => {
    const key = JSON.stringify(args);
    if (!state.cache.has(key)) state.cache.set(key, await fn(...args));
    return state.cache.get(key);
} }));
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ from: () => ({
    select: (selection: string) => ({ order: () => ({ range: async (from: number, to: number) => {
        state.reads.push(from);
        if (state.error && from >= state.failFrom) return { data: null, error: state.error };
        const columns = selection.split(',').map(value => value.trim());
        const absent = columns.find(column => state.missing.has(column));
        if (absent) return { data: null, error: { code: '42703', message: `column auspicious_names.${absent} does not exist` } };
        return {
            data: state.rows.slice(from, to + 1).map(row => Object.fromEntries(columns.map(column => [column, row[column]]))),
            error: null, count: state.rows.length,
        };
    } }) }),
}) }) }));
import { fetchAllPublicNames } from './publicNames';

beforeEach(() => {
    state.cache.clear(); state.error = null; state.failFrom = 0; state.missing.clear(); state.reads = [];
    state.rows = [{ name: 'กมล', gender: 'neutral', pronunciation: 'กะ-มน', meaning: 'ใจ', meaning_status: 'approved', publication_status: 'published' }];
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-only');
    vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

test.each([
    { message: 'TypeError: fetch failed', code: '' },
    { message: 'permission denied for table auspicious_names', code: '42501' },
])('recovers immediately after a failed query without caching the failure: $message', async error => {
    state.error = error;
    await expect(fetchAllPublicNames(true)).rejects.toThrow('Cannot safely load reviewed public names');
    state.error = null;
    expect((await fetchAllPublicNames(true)).some(row => row.name === 'กมล')).toBe(true);
    await fetchAllPublicNames(true);
    expect(state.reads).toEqual([0, 0]); // Successful data still uses the cache.
});

test('retains cached schema compatibility and existing publication/review controls', async () => {
    state.missing = new Set(['pronunciation_draft', 'pronunciation_variants', 'pronunciation_status']);
    state.rows.push({ ...state.rows[0], name: 'กซ่อน', publication_status: 'hidden' },
        { ...state.rows[0], name: 'กปฏิเสธ', meaning_status: 'rejected' });
    const names = await fetchAllPublicNames(true);
    expect(names.some(row => row.name === 'กซ่อน')).toBe(false);
    expect(names.find(row => row.name === 'กปฏิเสธ')?.meaning).toBeUndefined();
    expect(names.find(row => row.name === 'กมล')?.meaning).toBe('ใจ');
    await fetchAllPublicNames(true);
    expect(state.reads).toHaveLength(4);
});

test('a later page outage never publishes partial data and recovers using successful cached pages', async () => {
    state.rows = Array.from({ length: 1001 }, (_, index) => ({ ...state.rows[0], name: `กมล${index}` }));
    state.failFrom = 1000;
    state.error = { message: 'TypeError: fetch failed' };
    await expect(fetchAllPublicNames(true)).rejects.toThrow('Cannot safely load reviewed public names');
    state.error = null;
    expect((await fetchAllPublicNames(true)).some(row => row.name === 'กมล1000')).toBe(true);
    expect(state.reads).toEqual([0, 1000, 1000]);
});
