import { createHmac } from 'node:crypto';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    order: vi.fn(), complete: vi.fn(), member: vi.fn(), duplicate: vi.fn(), package: vi.fn(),
    db: vi.fn(), network: vi.fn(), not: vi.fn(),
}));
vi.mock('@/lib/commerceServer', () => ({
    createTopupOrder: mocks.order, completeVerifiedTopup: mocks.complete,
    commerceService: () => ({ from: mocks.db }),
}));
import { POST } from './route';

const channelSecret = 'fixture-signing';
const signed = (type = 'image', source = 'user') => {
    const body = JSON.stringify({ events: [{
        type: 'message', message: { type, id: 'fixture', text: 'member@example.test' },
        source: { type: source, userId: 'line-member' }, replyToken: 'fixture',
    }] });
    return new Request('https://example.test/api/webhook/line', {
        method: 'POST', body,
        headers: { 'x-line-signature': createHmac('sha256', channelSecret).update(body).digest('base64') },
    });
};

beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('NEXT_PUBLIC_CF_STAGING', '0');
    vi.stubEnv('NEXT_PUBLIC_CF_PREVIEW', '0');
    vi.stubEnv('CHANNEL_SECRET', channelSecret);
    vi.stubEnv('CHANNEL_ACCESS_TOKEN', 'fixture-token');
    vi.stubEnv('SLIP2GO_SECRET_KEY', 'fixture-verification');
    vi.stubEnv('SLIP2GO_ENDPOINT', 'https://example.test/verify');
    vi.stubEnv('LINE_ADMIN_USER_ID', '');
    mocks.member.mockResolvedValue({ data: { id: 'fixture-member' } });
    mocks.duplicate.mockResolvedValue({ data: null });
    mocks.package.mockResolvedValue({ data: { id: 'tier_pro' } });
    mocks.db.mockImplementation((table: string) => {
        const query = {
            select: () => query, eq: () => query, limit: () => query,
            not: mocks.not.mockImplementation(() => query),
            in: async () => ({ data: [{ key: 'promptpay_number', value: '0901234567' }] }),
            maybeSingle: table === 'user_profiles' ? mocks.member : table === 'slips' ? mocks.duplicate : mocks.package,
        };
        return query;
    });
    mocks.network.mockImplementation(async (url: string) => {
        if (url.startsWith('https://api-data.line.me/')) return new Response(new Blob(['fixture'], { type: 'image/png' }));
        if (url === 'https://example.test/verify') return Response.json({ code: '200200', data: { amount: 249, transRef: 'bank-ref' } });
        if (url.endsWith('/reply')) return Response.json({});
        throw new Error('unexpected network request');
    });
    vi.stubGlobal('fetch', mocks.network);
    mocks.order.mockResolvedValue({ id: 'order', amount_satang: 24900, name: 'pro' });
    mocks.complete.mockResolvedValue({ credits: 350, already_processed: false, transaction_id: 'txn' });
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('LINE webhook', () => {
    it('fails closed in staging, without credentials and with a bad signature', async () => {
        vi.stubEnv('NEXT_PUBLIC_CF_STAGING', '1');
        expect((await POST(signed())).status).toBe(403);
        vi.stubEnv('NEXT_PUBLIC_CF_STAGING', '0');
        vi.stubEnv('CHANNEL_SECRET', '');
        expect((await POST(signed())).status).toBe(503);
        vi.stubEnv('CHANNEL_SECRET', 'unrelated');
        expect((await POST(signed())).status).toBe(403);
        expect(mocks.network).not.toHaveBeenCalled();
        expect(mocks.db).not.toHaveBeenCalled();
    });
    it('ignores group images and never links a profile with email alone', async () => {
        expect((await POST(signed('image', 'group'))).status).toBe(200);
        expect(mocks.network).not.toHaveBeenCalled();
        expect((await POST(signed('text'))).status).toBe(200);
        expect(mocks.network).toHaveBeenCalledOnce();
        expect(mocks.db).not.toHaveBeenCalled();
    });
    it('requires an existing verified member before downloading the slip', async () => {
        mocks.member.mockResolvedValue({ data: null });
        expect((await POST(signed())).status).toBe(200);
        expect(mocks.not).toHaveBeenCalledWith('line_verified_at', 'is', null);
        expect(mocks.network).toHaveBeenCalledOnce();
        expect(mocks.network.mock.calls[0][0]).toMatch(/\/reply$/);
        expect(mocks.complete).not.toHaveBeenCalled();
    });
    it('uses the verified bank amount, server package and the atomic checkout RPC', async () => {
        expect((await POST(signed())).status).toBe(200);
        const body = mocks.network.mock.calls[1][1].body as FormData;
        expect(JSON.parse(String(body.get('payload')))).toMatchObject({
            checkReceiver: [{ accountNumber: '0901234567' }], checkDate: { type: 'gte' },
        });
        expect(mocks.order).toHaveBeenCalledWith('fixture-member', 'tier_pro', 'slip2go');
        expect(mocks.complete).toHaveBeenCalledWith(expect.objectContaining({
            amountSatang: 24900, gateway: 'slip2go', reference: 'bank-ref', orderId: 'order',
        }));
        expect(mocks.db).not.toHaveBeenCalledWith('credit_transactions');
    });
    it('does not fulfill reused slips, unlisted transfers or changed package prices', async () => {
        mocks.duplicate.mockResolvedValueOnce({ data: { id: 'used' } });
        expect((await POST(signed())).status).toBe(200);
        mocks.package.mockResolvedValueOnce({ data: null });
        expect((await POST(signed())).status).toBe(200);
        expect(mocks.order).not.toHaveBeenCalled();
        mocks.order.mockResolvedValueOnce({ id: 'changed', amount_satang: 25000 });
        expect((await POST(signed())).status).toBe(200);
        expect(mocks.complete).not.toHaveBeenCalled();
    });
    it('does not announce credits if the transactional write fails', async () => {
        mocks.complete.mockRejectedValueOnce(new Error('rollback'));
        expect((await POST(signed())).status).toBe(500);
        expect(mocks.network).toHaveBeenCalledTimes(2);
    });
});
