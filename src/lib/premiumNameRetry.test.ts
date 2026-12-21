import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { fetchPublicPremiumNameDetails } from './premiumNameDetails';

const state = vi.hoisted(() => ({
    cache: new Map<string, unknown>(),
    read: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({
    unstable_cache: (load: (...args: unknown[]) => Promise<unknown>, key: string[]) =>
        async (...args: unknown[]) => {
            const id = JSON.stringify([key, args]);
            if (!state.cache.has(id)) state.cache.set(id, await load(...args));
            return state.cache.get(id);
        },
}));
vi.mock('@supabase/supabase-js', () => ({
    createClient: () => ({
        from: (table: string) => ({
            select: () => ({ order: () => ({ range: () => state.read(table) }) }),
        }),
    }),
}));

beforeEach(() => {
    state.cache.clear();
    state.read.mockReset();
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-only');
});
afterEach(() => { vi.unstubAllEnvs(); });

test.each([
    ['premium_names', { message: 'Temporary outage' }],
    ['auspicious_names', { code: '42501', message: 'permission denied on publication_status' }],
    ['auspicious_names', null],
] as const)('retries after a failed or incomplete %s read without flushing successful pages', async (failedTable, error) => {
    let fail = true;
    state.read.mockImplementation((table: string) => {
        if (table === failedTable && fail) return { data: null, error };
        return { data: [{ name: 'กมล' }, { name: 'อรุณ', publication_status: 'hidden' }], error: null };
    });
    await expect(fetchPublicPremiumNameDetails()).rejects.toThrow();
    fail = false;
    const names = await fetchPublicPremiumNameDetails();
    expect(names.map(row => row.name)).toEqual(['กมล']);
    expect(await fetchPublicPremiumNameDetails()).toEqual(names);
    expect(state.read).toHaveBeenCalledTimes(3);
});
