import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
    createOrder: vi.fn(), complete: vi.fn(), verify: vi.fn(),
    order: { id: '10000000-0000-4000-8000-000000000001', user_id: 'member', amount_satang: 24900, package_id: 'tier_pro', gateway: 'slip2go', created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 86400000).toISOString() },
}));
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ auth: { getUser: async () => ({ data: { user: { id: 'member' } }, error: null }) } }) }));
vi.mock('@/lib/commerceServer', () => ({
    createTopupOrder: mocks.createOrder, completeVerifiedTopup: mocks.complete,
    commerceService: () => ({ from: (table: string) => {
        const query = { select: () => query, eq: () => query,
            maybeSingle: async () => ({ data: table === 'topup_orders' ? mocks.order : null, error: null }),
            in: async () => ({ data: [{ key: 'promptpay_number', value: '0901234567' }], error: null }),
        }; return query;
    } }),
}));
import { POST } from './route';
function request(fields: Record<string, string>) {
    const form = new FormData();
    form.append('image', new Blob(['fixture'], { type: 'image/png' }), 'slip.png');
    for (const [key, value] of Object.entries(fields)) form.append(key, value);
    return new Request('https://www.namemongkol.com/api/verify-slip', { method: 'POST', headers: { authorization: 'Bearer fixture' }, body: form });
}
beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_CF_PREVIEW', '0');
    vi.stubEnv('NEXT_PUBLIC_CF_STAGING', '0');
    vi.clearAllMocks(); vi.stubEnv('SLIP2GO_SECRET_KEY', 'fixture');
    mocks.createOrder.mockResolvedValue({ id: mocks.order.id });
    mocks.complete.mockResolvedValue({ credits: 350, already_processed: false });
    mocks.verify.mockResolvedValue(new Response(JSON.stringify({ code: '200200', data: { transRef: 'verified-bank-reference', amount: 249 } }), { status: 200 }));
    vi.stubGlobal('fetch', mocks.verify);
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
describe('restored checkout compatibility', () => {
    it('blocks real slips in staging before creating an order or contacting the provider', async () => {
        vi.stubEnv('NEXT_PUBLIC_CF_STAGING', '1');
        expect((await POST(request({ tier_id: 'tier_pro' }))).status).toBe(403);
        expect(mocks.createOrder).not.toHaveBeenCalled();
        expect(mocks.verify).not.toHaveBeenCalled();
        expect(mocks.complete).not.toHaveBeenCalled();
    });
    it('accepts the old form while ignoring forged price and credit grants', async () => {
        const response = await POST(request({ tier_id: 'tier_pro', payment_amount: '0.01', credit_amount: '999999' }));
        expect(response.status).toBe(200);
        expect(mocks.createOrder).toHaveBeenCalledWith('member', 'tier_pro', 'slip2go');
        expect(mocks.complete).toHaveBeenCalledWith(expect.objectContaining({ amountSatang: 24900, reference: 'verified-bank-reference' }));
        const payload = JSON.parse(mocks.verify.mock.calls[0][1].body.get('payload'));
        expect(payload.checkAmount).toEqual({ type: 'eq', amount: '249.00' });
        expect((await response.json()).data.creditAmount).toBe(350);
    });
    it('rejects an unrecognized legacy package before verification or fulfillment', async () => {
        const response = await POST(request({ tier_id: 'custom', credit_amount: '999999' }));
        expect(response.status).toBe(400);
        expect((await response.json()).message).toBeTruthy();
        expect(mocks.createOrder).not.toHaveBeenCalled(); expect(mocks.verify).not.toHaveBeenCalled(); expect(mocks.complete).not.toHaveBeenCalled();
    });
    it('continues to accept in-flight orders from the newer checkout', async () => {
        expect((await POST(request({ order_id: mocks.order.id }))).status).toBe(200);
        expect(mocks.createOrder).not.toHaveBeenCalled(); expect(mocks.complete).toHaveBeenCalledOnce();
    });
    it('never grants credits when the verified bank amount differs from the server package', async () => {
        mocks.verify.mockResolvedValue(new Response(JSON.stringify({ code: '200200', data: { transRef: 'wrong-amount', amount: 1 } }), { status: 200 }));
        expect((await POST(request({ tier_id: 'tier_pro', payment_amount: '1' }))).status).toBe(400);
        expect(mocks.complete).not.toHaveBeenCalled();
    });
});
