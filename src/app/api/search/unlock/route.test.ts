import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { POST } from './route';

const db = vi.hoisted(() => ({
    getUser: vi.fn(), from: vi.fn(), select: vi.fn(), eq: vi.fn(),
    single: vi.fn(), rpc: vi.fn(), insert: vi.fn(),
}));
vi.mock('@/lib/sessionClient', () => ({
    createAuthedClient: async () => ({ auth: { getUser: db.getUser }, from: db.from, rpc: db.rpc }),
}));

const origin = 'https://preview.test';
const expectedUser = '11111111-1111-4111-8111-111111111111';
const purchase = {
    confirmedCost: 10, expectedUser, expectedBalance: 30,
    selectedDay: 'all', selectedGender: 'all', selectedLetter: 'all',
    names: Array.from({ length: 20 }, (_, i) => ({ name: 'ชื่อ' + i, numerology: 24, suitableDays: ['monday'] })),
};
const profile = { credits: 0, welcome_credits: 30, welcome_credits_granted_at: new Date().toISOString(), tier: 'free' };
function post(body = {}, requestOrigin = origin) {
    return POST(new Request(origin + '/api/search/unlock', {
        method: 'POST', headers: { origin: requestOrigin, 'content-type': 'application/json' },
        body: JSON.stringify({ ...purchase, ...body }),
    }));
}

beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_CF_PREVIEW', '1');
    vi.resetAllMocks();
    db.getUser.mockResolvedValue({ data: { user: { id: expectedUser, is_anonymous: false } } });
    db.from.mockReturnValue(db);
    db.select.mockReturnValue(db);
    db.eq.mockReturnValue(db);
    db.single.mockResolvedValue({ data: profile });
    db.rpc.mockResolvedValue({ error: null });
    db.insert.mockResolvedValue({ error: null });
});
afterEach(() => { vi.unstubAllEnvs(); });

it('charges exactly 10 for a confirmed batch and does not repeat it on a stale balance', async () => {
    const result = await post();
    expect(result.headers.get('cache-control')).toContain('no-store');
    expect(await result.json()).toMatchObject({ success: true, charged: 10 });
    expect(db.rpc).toHaveBeenCalledWith('deduct_credits', { amount: 10 });
    expect(db.insert).not.toHaveBeenCalled();
    db.single.mockResolvedValue({ data: { ...profile, welcome_credits: 20 } });
    expect((await post()).status).toBe(409);
    expect(db.rpc).toHaveBeenCalledTimes(1);
});

it('requires the confirmed account, active credits, same origin and preview environment', async () => {
    expect((await post({}, 'https://other.test')).status).toBe(403);
    expect((await post({ expectedUser: '22222222-2222-4222-8222-222222222222' })).status).toBe(401);
    db.single.mockResolvedValue({ data: { ...profile, welcome_credits_granted_at: '2020-01-01' } });
    expect((await post()).status).toBe(409);
    db.getUser.mockResolvedValue({ data: { user: null } });
    expect((await post()).status).toBe(401);
    vi.stubEnv('NEXT_PUBLIC_CF_PREVIEW', '0');
    expect((await post()).status).toBe(404);
    expect(db.rpc).not.toHaveBeenCalled();
});

it('rejects anonymous sessions even when they have a matching id', async () => {
    db.getUser.mockResolvedValue({ data: { user: { id: expectedUser, is_anonymous: true } } });
    expect((await post()).status).toBe(401);
    expect(db.from).not.toHaveBeenCalled();
    expect(db.rpc).not.toHaveBeenCalled();
});

it('blocks an overlapping debit in this isolate and releases the guard on failure', async () => {
    const started = Promise.withResolvers<void>();
    const end = Promise.withResolvers<{ error: { message: string } }>();
    db.rpc.mockImplementationOnce(() => { started.resolve(); return end.promise; });
    const first = post();
    await started.promise;
    const duplicate = await post();
    end.resolve({ error: { message: 'unknown result' } });
    expect((await first).status).toBe(502);
    expect(duplicate.status).toBe(409);
    expect(await duplicate.json()).toMatchObject({ code: 'PURCHASE_IN_PROGRESS' });
    expect(db.rpc).toHaveBeenCalledTimes(1);
    db.single.mockResolvedValue({data: {...profile, welcome_credits:20}});
    expect(await (await post()).json()).toMatchObject({code:'BALANCE_CHANGED'});
    expect(db.rpc).toHaveBeenCalledTimes(1);
});

it.each([
    { confirmedCost: 5 }, { amount: 1 }, { names: [] },
    { names: [...purchase.names, purchase.names[0]] },
    { names: [purchase.names[0], purchase.names[0]] },
])('rejects invalid purchases before any RPC', async override => {
    expect((await post(override)).status).toBe(400);
    expect(db.rpc).not.toHaveBeenCalled();
});

it.each(['pro', 'vvip'])('only appends the paid names to the signed-in %s history', async tier => {
    db.single.mockResolvedValue({ data: { ...profile, tier } });
    expect((await post({ names: [purchase.names[0]] })).status).toBe(200);
    expect(db.rpc).toHaveBeenCalledTimes(1);
    expect(db.insert).toHaveBeenCalledWith(expect.objectContaining({
        user_id: expectedUser, type: 'name_search',
        input_data: expect.objectContaining({ unlockedCount: 1 }),
        result_data: [expect.objectContaining({ name: 'ชื่อ0', totalScore: 24 })],
    }));
});

it('keeps the names unlocked if the history write fails after payment', async () => {
    db.single.mockResolvedValue({ data: { ...profile, tier: 'pro' } });
    db.insert.mockRejectedValue(new Error('offline'));
    expect(await (await post()).json()).toMatchObject({ success: true, charged: 10, historyFailed: true });
    expect(db.rpc).toHaveBeenCalledTimes(1);
});

it('neither retries a failed charge nor writes history', async () => {
    db.single.mockResolvedValue({ data: { ...profile, tier: 'vvip' } });
    db.rpc.mockResolvedValue({ error: { message: 'Insufficient credits' } });
    expect((await post()).status).toBe(409);
    expect(db.rpc).toHaveBeenCalledTimes(1);
    expect(db.insert).not.toHaveBeenCalled();
});
