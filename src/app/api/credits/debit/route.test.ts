import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { POST } from './route';

const db = vi.hoisted(() => ({
    getUser: vi.fn(), from: vi.fn(), select: vi.fn(), eq: vi.fn(),
    maybeSingle: vi.fn(), single: vi.fn(), rpc: vi.fn(), insert: vi.fn(),
}));
vi.mock('@/lib/sessionClient', () => ({
    createAuthedClient: async () => ({ auth: { getUser: db.getUser }, from: db.from, rpc: db.rpc }),
}));

const origin = 'https://preview.test';
const expectedUser = '11111111-1111-4111-8111-111111111111';
const purchase = { service: 'home-analysis', confirmedCost: 10, expectedUser, expectedBalance: 30 };
const profile = { credits: 0, welcome_credits: 30, welcome_credits_granted_at: new Date().toISOString(), tier: 'free' };
function post(body = {}, requestOrigin = origin) {
    return POST(new Request(origin + '/api/credits/debit', {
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
    db.maybeSingle.mockResolvedValue({ data: { premium: true } });
    db.single.mockResolvedValue({ data: profile });
    db.rpc.mockResolvedValue({ error: null });
    db.insert.mockResolvedValue({ error: null });
});
afterEach(() => { vi.unstubAllEnvs(); });


it.each([
    ['name-analysis', 5, { count: 1 }], ['name-analysis', 5, { count: 10 }],
    ['name-analysis', 30, { count: 11 }], ['name-analysis', 30, { count: 100 }],
    ['name-analysis', 100, { count: 101 }], ['name-analysis', 100, { count: 1000 }],
    ['name-generator', 50, undefined], ['home-analysis', 10, undefined], ['premium-search', 15, undefined],
    ['certificate', 20, undefined], ['custom-wallpaper', 15, undefined], ['wallpaper', 10, { wallpaperId: 1001 }],
    ['wallpaper', 15, { wallpaperId: 1 }],
] as const)('enforces %s cost %i with the member RPC', async (service, confirmedCost, details) => {
    db.single.mockResolvedValue({ data: { ...profile, credits: 70 } });
    const res = await post({ service, confirmedCost, expectedBalance: 100, details });
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    expect(await res.json()).toMatchObject({ success: true, charged: confirmedCost });
    expect(db.rpc).toHaveBeenNthCalledWith(1, 'deduct_credits', { amount: confirmedCost });
    expect(db.rpc).toHaveBeenCalledTimes(service === 'wallpaper' ? 2 : 1);
    expect(db.insert).not.toHaveBeenCalled();
});
it('rejects stale quotes, arbitrary fields, invalid quantities, free wallpapers and a mismatched session', async () => {
    for (const data of [{ confirmedCost: -10 }, { confirmedCost: 1 }, { service: 'vip' }, { tier: 'vvip' },
        { expectedBalance: 31 }, { service: 'name-analysis', details: { count: 1001 } },
        { service: 'name-analysis', details: { count: 11 }, confirmedCost: 5 },
        { service: 'wallpaper', details: { wallpaperId: 1012 }, confirmedCost: 15 }]) {
        expect((await post(data)).ok).toBe(false);
    }
    db.maybeSingle.mockResolvedValue({ data: { premium: false } });
    expect((await post({ service: 'wallpaper', details: { wallpaperId: 4 }, confirmedCost: 15 })).status).toBe(409);
    expect((await post({ expectedUser: '11111111-1111-4111-8111-111111111112' })).status).toBe(401);
    db.getUser.mockResolvedValue({ data: { user: { id: expectedUser, is_anonymous: true } } });
    expect((await post()).status).toBe(401);
    expect((await post({}, 'https://another.test')).status).toBe(403);
    vi.stubEnv('NEXT_PUBLIC_CF_PREVIEW', '0');
    expect((await post()).status).toBe(404);
    expect(db.rpc).not.toHaveBeenCalled();
});
it('blocks expired welcome credits, an insufficient balance and a stale replay', async () => {
    db.single.mockResolvedValueOnce({ data: { ...profile, welcome_credits_granted_at: '2020-01-01' } });
    expect((await post()).status).toBe(409);
    expect((await post({ service: 'name-generator', confirmedCost: 50 })).status).toBe(409);
    expect((await post()).ok).toBe(true);
    db.single.mockResolvedValueOnce({ data: { ...profile, welcome_credits: 20 } });
    expect((await post()).status).toBe(409);
    expect(db.rpc).toHaveBeenCalledTimes(1);
});
it('rejects overlapping confirmations and never retries a lost response', async () => {
    db.rpc.mockRejectedValueOnce(new Error('response lost'));
    const results = await Promise.all([post(), post()]);
    expect(results.map(r => r.status).sort()).toEqual([409, 502]);
    expect(db.rpc).toHaveBeenCalledTimes(1);
});
it('still delivers a paid batch if optional history cannot be saved', async () => {
    db.single.mockResolvedValue({ data: { ...profile, tier: 'pro' } });
    db.insert.mockRejectedValueOnce(new Error('unavailable'));
    const history = { selectedDay: 'all', selectedScore: 'All', leadingChar: 'all', selectedLetter: '',
        names: [{ name: 'กมล', totalScore: 99, suitableDays: ['จันทร์'], scoreBreakdown: [] }] };
    const res = await post({ service: 'premium-search', confirmedCost: 15, details: { history } });
    expect(await res.json()).toMatchObject({ success: true, charged: 15, recorded: false });
    expect(db.insert).toHaveBeenCalledWith(expect.objectContaining({ user_id: expectedUser, type: 'gacha' }));
    expect(db.rpc).toHaveBeenCalledTimes(1);
});
