import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { PET_NAME_SEEDS } from '@/data/petNamesSeed';
import { DEFAULT_PET_NAME_FILTERS as filters } from '@/lib/petNameScoring';
import { POST as query } from '../query/route';
import { POST as unlock } from './route';

const state = vi.hoisted(() => ({
    user: { id: 'owner', is_anonymous: false } as { id: string; is_anonymous: boolean } | null,
    slugs: [] as string[],
    rpc: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('cloudflare:workers', () => ({ env: { NM_PREMIUM_SUPABASE_SECRET: 'worker-fixture' } }));
vi.mock('@/lib/petNames', () => ({ getPublicPetNames: async () => PET_NAME_SEEDS }));
vi.mock('@supabase/supabase-js', () => ({
    createClient: (_url: string, key: string) => {
        expect(key).toBe('worker-fixture');
        return { rpc: state.rpc };
    },
}));
vi.mock('@/utils/supabaseServer', () => ({
    createClient: async () => ({
        auth: { getUser: async () => ({ data: { user: state.user } }) },
        rpc: async () => ({ data: { total_credits: state.slugs.length ? 15 : 30 } }),
        from: () => {
            const chain = {
                select: () => chain, eq: () => chain, contains: () => chain,
                maybeSingle: async () => ({ data: state.slugs.length ? { result_slugs: state.slugs } : null }),
                limit: async () => ({ data: state.slugs.length ? [{ id: 'receipt' }] : [] }),
            };
            return chain;
        },
    }),
}));
const request = (payload: unknown, cost = '15') => new Request('https://preview.example/api/pet-names/unlock', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-NM-Account': 'owner', 'X-NM-Confirmed-Cost': cost },
    body: JSON.stringify(payload),
});
const search = { mode: 'search', filters };
const analysis = { mode: 'analysis', filters, name: PET_NAME_SEEDS[0].nameTh };

beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_CF_PREVIEW', '1');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.example');
    state.user = { id: 'owner', is_anonymous: false };
    state.slugs = [];
    state.rpc.mockReset().mockImplementation(async (_fn, params) => {
        const status = state.slugs.length ? 'already_unlocked' : 'unlocked';
        state.slugs = params.p_result_slugs;
        return { data: { status, remaining_credits: 15 } };
    });
});
afterEach(() => vi.unstubAllEnvs());

describe('Cloudflare pet-name credits', () => {
    test.each([search, analysis])('restores the confirmed $mode result and reopens without extra credits', async input => {
        const preview = await (await query(request(input))).json();
        expect(preview).toMatchObject({ viewer: { userId: 'owner' }, cost: 15, canUnlock: true });
        expect(state.rpc).not.toHaveBeenCalled();
        const confirmed = { ...input, fingerprint: preview.fingerprint };
        const result = await (await unlock(request(confirmed))).json();
        expect(result).toMatchObject({ success: true, unlockStatus: 'unlocked', remainingCredits: 15, isUnlocked: true });
        expect(result.results).toHaveLength(input.mode === 'search' ? 12 : 1);
        expect(state.rpc).toHaveBeenCalledExactlyOnceWith('unlock_pet_name_result', expect.objectContaining({
            p_user_id: 'owner', p_unlock_type: input.mode, p_fingerprint: preview.fingerprint,
        }));
        expect(await (await unlock(request(confirmed))).json()).toMatchObject({ unlockStatus: 'already_unlocked', remainingCredits: 15 });
    });
    test('rejects changed price, stale filters, free results, account switches and guests before any debit', async () => {
        const payload = { ...search, fingerprint: 'stale-filter' };
        expect((await unlock(request(payload, '0'))).status).toBe(409);
        expect((await unlock(request(payload))).status).toBe(409);
        expect((await unlock(request({ ...payload, filters: { ...filters, initial: '0' } }))).status).toBe(409);
        expect((await unlock(request({ ...analysis, name: 'unlisted-example', fingerprint: 'unlisted-slug' }))).status).toBe(409);
        state.user = { id: 'another', is_anonymous: false };
        expect((await unlock(request(payload))).status).toBe(409);
        state.user = { id: 'owner', is_anonymous: true };
        expect((await unlock(request(payload))).status).toBe(401);
        state.user = null;
        expect((await unlock(request(payload))).status).toBe(401);
        expect(state.rpc).not.toHaveBeenCalled();
    });
    test('reports insufficient credits, unknown receipts and missing ownership without claiming success', async () => {
        const { fingerprint } = await (await query(request(search))).json();
        const payload = { ...search, fingerprint };
        state.rpc.mockResolvedValueOnce({ data: { status: 'insufficient_credits', remaining_credits: 10 } });
        expect((await unlock(request(payload))).status).toBe(402);
        for (const data of [null, { status: 'pending' }, { status: 'unlocked' }]) {
            state.rpc.mockResolvedValueOnce({ data });
            expect((await unlock(request(payload))).status).toBe(503);
        }
    });
});
