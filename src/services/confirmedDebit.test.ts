import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { confirmedDebit } from './confirmedDebit';
import { deductCredits, savePremiumUnlockHistoryIfEligible } from './premiumSearchService';

const db = vi.hoisted(() => ({
    auth: { getSession: vi.fn() }, rpc: vi.fn(), from: vi.fn(),
}));
vi.mock('@/utils/supabase', () => ({ supabase: db }));
const send = vi.fn();

beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_CF_PREVIEW', '1');
    vi.stubGlobal('fetch', send);
    vi.stubGlobal('navigator', {});
});

afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetAllMocks();
});

describe('confirmed credit actions', () => {
    it.each([
        ['name-generator', 50, undefined],
        ['home-analysis', 10, undefined],
        ['certificate', 20, undefined],
        ['custom-wallpaper', 15, undefined],
        ['name-analysis', 5, { count: 10 }],
        ['name-analysis', 30, { count: 11 }],
        ['name-analysis', 100, { count: 101 }],
        ['wallpaper', 15, { wallpaperId: 8 }],
        ['wallpaper', 10, { wallpaperId: 1001 }],
    ] as const)('posts %s at %i once for the confirmed member', async (service, cost, details) => {
        send.mockResolvedValue(Response.json({ success: true, charged: cost }));
        expect((await confirmedDebit(service, 'member', cost, 125, details)).error).toBeNull();
        expect(send).toHaveBeenCalledTimes(1);
        expect(send).toHaveBeenCalledWith('/api/credits/debit', expect.objectContaining({
            method: 'POST', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
        }));
        expect(JSON.parse(send.mock.calls[0][1].body)).toEqual({
            service, confirmedCost: cost, expectedBalance: 125, expectedUser: 'member', details,
        });
        expect(db.rpc).not.toHaveBeenCalled();
    });

    it('sends limited history with the premium-search debit and skips browser writes', async () => {
        const params = {
            userId: 'member', selectedDay: 'monday', targetScore: '', leadingCharType: 'Any' as const,
            selectedLetter: 'ก',
            unlockedNames: Array.from({ length: 40 }, (_, i) => ({
                name: 'ก' + i, totalScore: 24, suitableDays: ['monday'], scoreBreakdown: ['1'], gender: 'female' as const,
            })),
        };
        send.mockResolvedValue(Response.json({ success: true, charged: 15, recorded: false }));
        await expect(deductCredits(15, 30, params)).resolves.toEqual({ recorded: false });
        await savePremiumUnlockHistoryIfEligible(params);
        expect(send).toHaveBeenCalledTimes(1);
        const body = JSON.parse(send.mock.calls[0][1].body);
        expect(body.service).toBe('premium-search');
        expect(body.details.history.names).toHaveLength(20);
        expect(body.details.history.names[0]).toEqual({
            name: 'ก20', totalScore: 24, suitableDays: ['monday'], scoreBreakdown: ['1'],
        });
        expect(db.from).not.toHaveBeenCalled();
        expect(db.rpc).not.toHaveBeenCalled();
    });

    it('stops invalid charges before dispatch', async () => {
        for (const [amount, balance] of [[20, 19], [0, 25], [20, NaN], [-5, 25]]) {
            expect((await confirmedDebit('certificate', 'member', amount, balance)).error).toBeTruthy();
        }
        expect(send).not.toHaveBeenCalled();
        expect(db.rpc).not.toHaveBeenCalled();
    });

    it('never retries or falls through to RPC on failure, a changed amount or a lost response', async () => {
        send.mockResolvedValueOnce(Response.json({ error: 'ยอดเครดิตเปลี่ยน' }, { status: 409 }))
            .mockResolvedValueOnce(Response.json({ success: true, charged: 30 }))
            .mockRejectedValueOnce(new Error('offline'));
        for (let i = 1; i <= 3; i++) {
            expect((await confirmedDebit('certificate', 'member', 20, 45)).error).toBeTruthy();
            expect(send).toHaveBeenCalledTimes(i);
        }
        expect(db.rpc).not.toHaveBeenCalled();
    });

    it('uses normal RPC only for the unchanged signed-in account outside preview', async () => {
        vi.stubEnv('NEXT_PUBLIC_CF_PREVIEW', '0');
        db.auth.getSession.mockResolvedValueOnce({ data: { session: { user: { id: 'other' } } } })
            .mockResolvedValueOnce({ data: { session: { user: { id: 'member', is_anonymous: true } } } })
            .mockResolvedValueOnce({ data: { session: { user: { id: 'member' } } } });
        db.rpc.mockResolvedValue({ error: null });
        expect((await confirmedDebit('certificate', 'member', 20, 50)).error).toBeTruthy();
        expect((await confirmedDebit('certificate', 'member', 20, 50)).error).toBeTruthy();
        expect((await confirmedDebit('certificate', 'member', 20, 50)).error).toBeNull();
        expect(db.rpc).toHaveBeenCalledExactlyOnceWith('deduct_credits', { amount: 20 });
        expect(send).not.toHaveBeenCalled();
    });

    it('navigates to the production recharge page outside the preview router', async () => {
        vi.resetModules();
        const { openTopup } = await import('./confirmedDebit');
        const assign = vi.fn();
        vi.stubGlobal('window', { location: { assign } });
        const router = { push: vi.fn() };
        openTopup(router);
        expect(assign).toHaveBeenCalledWith('https://www.namemongkol.com/topup');
        expect(router.push).not.toHaveBeenCalled();
    });
});
