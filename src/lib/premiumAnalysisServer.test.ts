import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
    user: { id: 'owner', is_anonymous: false } as { id: string; is_anonymous: boolean } | null,
    previous: null as unknown, profile: { credits: 0, welcome_credits: 30, welcome_credits_granted_at: new Date().toISOString(), tier: 'vvip' },
    readError: null as unknown, rpc: vi.fn(), catalog: vi.fn(), generate: vi.fn(), filters: [] as [string, unknown][],
}));
vi.mock('./comparisonReportServer', async () => {
    const { NextResponse } = await import('next/server');
    return { reportAuth: async () => ({ user: mocks.user }),
        reportResponse: (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } }),
        reportFailure: (status: number, error: string) => NextResponse.json({ success: false, error }, { status }) };
});
vi.mock('./commerceServer', () => ({ commerceService: () => ({
    from: (table: string) => {
        const chain = { select: () => chain, eq: (key: string, value: unknown) => { mocks.filters.push([key, value]); return chain; },
            maybeSingle: async () => ({ data: table === 'user_profiles' ? mocks.profile : mocks.previous, error: mocks.readError }) };
        return chain;
    }, rpc: mocks.rpc,
}) }));
vi.mock('./premiumNameDetails', () => ({ fetchPublicPremiumNameDetails: mocks.catalog }));
vi.mock('cloudflare:workers', () => ({ env: { NM_PREMIUM_SUPABASE_SECRET: 'fixture' } }));
vi.mock('@supabase/supabase-js', async () => {
    const { commerceService } = await import('./commerceServer');
    return { createClient: (_url: string, key: string) => {
        if (key !== 'fixture') throw new Error('Unexpected binding');
        return commerceService();
    } };
});
vi.mock('./premiumNameCatalog', () => ({ buildPremiumNameCatalog: (data: unknown) => data }));
vi.mock('@/utils/premiumAnalysisUtils', () => ({ generatePremiumNames: mocks.generate, getAstrologicalDay: () => 'saturday' }));
import { recoverPremiumAnalysis, runPremiumAnalysis } from './premiumAnalysisServer';

const input = { surname: 'ทดสอบ', birthDate: '2000-01-01', birthTime: '12:00', gender: 'male', focus: 'WEALTH', excludedNames: [], isNewBatch: false };
const requestId = '10000000-0000-4000-8000-000000000001';
const request = (body: unknown = { requestId, input }) => new Request('https://example.test/api/premium-analysis', { method: 'POST', body: JSON.stringify(body) });
const result = [{ name: 'ชื่อทดสอบ', grade: 'A', totalScore: 54, meaning: 'ทดสอบ', notes: [] }];
describe('atomic premium analysis delivery', () => {
    const memberRequest = () => {
        const req = request();
        req.headers.set('X-NM-Account', 'owner');
        req.headers.set('X-NM-Confirmed-Cost', '30');
        req.headers.set('X-NM-Expected-Balance', '30');
        return req;
    };
    it('allows a real VVIP without a test flag and recovers a confirmed retry without a second debit', async () => {
        vi.stubEnv('NEXT_PUBLIC_CF_PREVIEW', '1');
        try {
            const response = await runPremiumAnalysis(memberRequest());
            expect(response.status).toBe(200);
            expect(await response.json()).toMatchObject({ success:true, remainingCredits:0 });
            mocks.previous = { input, snapshot: result, unlocked_at: '2026-12-16',
                context: { flow: 'legacy_vvip_v1', input_hash: createHash('sha256').update(JSON.stringify(input)).digest('hex') } };
            mocks.profile.welcome_credits = 0;
            expect(await (await runPremiumAnalysis(memberRequest())).json()).toMatchObject({ alreadyCompleted:true });
            expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith('complete_legacy_premium_analysis',
                expect.objectContaining({p_user_id:'owner',p_request_id:requestId}));
        } finally { vi.unstubAllEnvs(); }
    });
    it('checks price, balance and membership on the preview before generating names', async () => {
        vi.stubEnv('NEXT_PUBLIC_CF_PREVIEW', '1');
        try {
            const invalid = memberRequest();
            invalid.headers.delete('X-NM-Confirmed-Cost');
            expect((await runPremiumAnalysis(invalid)).status).toBe(400);
            invalid.headers.set('X-NM-Confirmed-Cost', '10');
            expect((await runPremiumAnalysis(invalid)).status).toBe(400);
            expect(mocks.filters).toHaveLength(0);
            mocks.profile.credits = 20;
            expect((await runPremiumAnalysis(memberRequest())).status).toBe(409);
            mocks.profile.credits = 0;
            for (const tier of ['pro','free']) {
                mocks.profile.tier = tier;
                expect((await runPremiumAnalysis(memberRequest())).status).toBe(403);
            }
            expect(mocks.generate).not.toHaveBeenCalled();
            expect(mocks.rpc).not.toHaveBeenCalled();
        } finally { vi.unstubAllEnvs(); }
    });
    it('rejects a changed preview account before accessing any privileged data', async () => {
        vi.stubEnv('NEXT_PUBLIC_CF_PREVIEW', '1');
        try {
            const changed = request();
            changed.headers.set('X-NM-Account', 'another-user');
            expect((await runPremiumAnalysis(changed)).status).toBe(409);
            expect(mocks.filters).toHaveLength(0);
            expect(mocks.rpc).not.toHaveBeenCalled();
        } finally {
            vi.unstubAllEnvs();
        }
    });
    beforeEach(() => {
        vi.clearAllMocks(); mocks.user = { id: 'owner', is_anonymous: false }; mocks.previous = null; mocks.readError = null; mocks.filters = [];
        mocks.profile = { credits: 0, welcome_credits: 30, welcome_credits_granted_at: new Date().toISOString(), tier: 'vvip' };
        mocks.catalog.mockResolvedValue([]); mocks.generate.mockReturnValue(result);
        mocks.rpc.mockResolvedValue({ data: { status: 'completed', input, results: result, remaining_credits: 0 }, error: null });
    });
    it('requires authentication, valid input, VVIP and an effective balance before generation', async () => {
        mocks.user = null; expect((await runPremiumAnalysis(request())).status).toBe(401);
        mocks.user = { id: 'owner', is_anonymous: false };
        expect((await runPremiumAnalysis(request({ requestId, input, price: 0 }))).status).toBe(400);
        mocks.profile.tier = 'pro'; expect((await runPremiumAnalysis(request())).status).toBe(403);
        mocks.profile.tier = 'vvip'; mocks.profile.welcome_credits_granted_at = '2000-01-01';
        expect((await runPremiumAnalysis(request())).status).toBe(402);
        expect(mocks.generate).not.toHaveBeenCalled(); expect(mocks.rpc).not.toHaveBeenCalled();
    });
    it('never calls a debit RPC on catalog failure, generation failure or empty results', async () => {
        mocks.catalog.mockRejectedValueOnce(new Error('offline'));
        expect((await runPremiumAnalysis(request())).status).toBe(503);
        mocks.generate.mockImplementationOnce(() => { throw new Error('failed'); });
        expect((await runPremiumAnalysis(request())).status).toBe(503);
        mocks.generate.mockReturnValueOnce([]); expect((await runPremiumAnalysis(request())).status).toBe(422);
        expect(mocks.rpc).not.toHaveBeenCalled();
    });
    it('submits a server-generated snapshot to the single atomic operation', async () => {
        const response = await runPremiumAnalysis(request());
        expect(response.headers.get('cache-control')).toContain('no-store');
        expect(await response.json()).toMatchObject({ success: true, remainingCredits: 0, results: result });
        expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith('complete_legacy_premium_analysis', expect.objectContaining({
            p_user_id: 'owner', p_request_id: requestId, p_snapshot: result,
            p_input: { ...input, astDay: 'saturday' },
        }));
    });
    it('recovers a lost response even with zero credits and a changed tier without generating or debiting again', async () => {
        mocks.previous = { input, snapshot: result, unlocked_at: '2026-12-16',
            context: { flow: 'legacy_vvip_v1', input_hash: createHash('sha256').update(JSON.stringify(input)).digest('hex') } };
        mocks.profile.welcome_credits = 0; mocks.profile.tier = 'free';
        expect(await (await runPremiumAnalysis(request())).json()).toMatchObject({ success: true, alreadyCompleted: true, remainingCredits: 0 });
        expect(mocks.generate).not.toHaveBeenCalled(); expect(mocks.rpc).not.toHaveBeenCalled();
        expect(mocks.filters).toContainEqual(['user_id', 'owner']);
    });
    it('rejects identity reuse for different input and fails closed on database errors', async () => {
        mocks.previous = { context: { flow: 'legacy_vvip_v1', input_hash: 'other' } };
        expect((await runPremiumAnalysis(request())).status).toBe(409);
        mocks.previous = null; mocks.readError = { message: 'unavailable' };
        expect((await runPremiumAnalysis(request())).status).toBe(503);
        expect(mocks.generate).not.toHaveBeenCalled(); expect(mocks.rpc).not.toHaveBeenCalled();
    });
    it('handles a balance change or an uncertain commit without attempting a negative refund', async () => {
        mocks.rpc.mockResolvedValueOnce({ data: { status: 'insufficient_credits' }, error: null });
        expect((await runPremiumAnalysis(request())).status).toBe(402);
        mocks.rpc.mockResolvedValueOnce({ data: null, error: { message: 'lost connection' } });
        expect((await runPremiumAnalysis(request())).status).toBe(503);
        expect(mocks.rpc).toHaveBeenCalledTimes(2);
        expect(mocks.rpc.mock.calls.every(call => call[0] === 'complete_legacy_premium_analysis')).toBe(true);
    });
    it('GET restores only a completed owner result and never invokes a debit', async () => {
        const read = () => recoverPremiumAnalysis(new Request(`https://example.test/api/premium-analysis?requestId=${requestId}`));
        expect((await read()).status).toBe(404);
        mocks.previous = { unlocked_at: '2026-12-16', input, snapshot: result, context: { flow: 'legacy_vvip_v1' } };
        expect(await (await read()).json()).toMatchObject({ success: true, results: result });
        expect(mocks.filters).toContainEqual(['user_id', 'owner']); expect(mocks.rpc).not.toHaveBeenCalled();
    });
});
