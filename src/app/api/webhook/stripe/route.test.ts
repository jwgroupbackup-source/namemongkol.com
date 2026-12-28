import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Stripe from 'stripe';

const mocks = vi.hoisted(() => ({ fulfill: vi.fn(), client: vi.fn(), order: vi.fn(), tier: vi.fn() }));
vi.mock('@/lib/stripeFulfillment', () => ({ fulfillStripeSession: mocks.fulfill }));
vi.mock('@/utils/supabaseServer', () => ({ createClient: mocks.client }));
vi.mock('@/lib/commerceServer', () => ({ createTopupOrder: mocks.order, getLegacyServerPackage: mocks.tier }));

import { POST } from './route';
import { createPromptPayCheckoutSession, verifyPromptPayTransaction } from '@/app/actions/stripe';

const secret = 'fixture_webhook';
const webhook = new Stripe('fixture', { httpClient: Stripe.createFetchHttpClient() }).webhooks;
function request(type = 'checkout.session.completed', status = 'paid', damaged = false) {
    const payload = JSON.stringify({ type, data: { object: { id: 'checkout-fixture', payment_status: status } } });
    const signature = webhook.generateTestHeaderString({ payload, secret });
    return new Request('https://example.test/api/webhook/stripe', {
        method: 'POST', headers: { 'stripe-signature': signature }, body: damaged ? payload + ' ' : payload,
    });
}
beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('NEXT_PUBLIC_CF_STAGING', '0');
    vi.stubEnv('NEXT_PUBLIC_CF_PREVIEW', '0');
    vi.stubEnv('STRIPE_SECRET_KEY', 'fixture');
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', secret);
    vi.stubGlobal('fetch', vi.fn(() => { throw new Error('External requests are disabled'); }));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('Stripe checkout in Workers', () => {
    it('sends only the server order amount over fetch and validates the returning member', async () => {
        mocks.client.mockResolvedValue({ auth: { getUser: async () => ({ data: { user: { id: 'owner' } } }) } });
        mocks.tier.mockResolvedValue({ id: 'tier_pro' });
        mocks.order.mockResolvedValue({ id: 'order', amount_satang: 24900, credits: 350, name: 'Pro' });
        const paid = { id: 'cs_fixture', payment_status: 'paid' };
        mocks.fulfill.mockResolvedValue({ credits: 350, already_processed: false });
        vi.mocked(fetch)
            .mockResolvedValueOnce(Response.json({ url: 'https://example.test/checkout' }))
            .mockResolvedValueOnce(Response.json(paid));
        const checkout = await createPromptPayCheckoutSession(249, 350, 'user supplied name');
        expect(checkout.url).toBe('https://example.test/checkout');
        expect(mocks.order).toHaveBeenCalledWith('owner', 'tier_pro', 'stripe', {});
        const options = vi.mocked(fetch).mock.calls[0][1];
        const payload = new URLSearchParams(String(options?.body));
        expect(payload.get('line_items[0][price_data][unit_amount]')).toBe('24900');
        expect(payload.get('line_items[0][price_data][product_data][name]')).toBe('Pro');
        expect(new Headers(options?.headers).get('idempotency-key')).toBe('topup:order');
        expect(await verifyPromptPayTransaction('cs_fixture')).toMatchObject({ success: true, credits: 350 });
        expect(mocks.fulfill).toHaveBeenCalledWith(paid, 'owner');
    });
    it.each(['checkout.session.completed', 'checkout.session.async_payment_succeeded'])('verifies the original body for %s', async type => {
        expect((await POST(request(type))).status).toBe(200);
        expect(mocks.fulfill).toHaveBeenCalledWith({ id: 'checkout-fixture', payment_status: 'paid' });
        expect(fetch).not.toHaveBeenCalled();
    });
    it('fails closed on tampering and ignores unpaid or unrelated events', async () => {
        expect((await POST(request(undefined, 'paid', true))).status).toBe(400);
        expect((await POST(request(undefined, 'unpaid'))).status).toBe(200);
        expect((await POST(request('checkout.session.expired'))).status).toBe(200);
        expect(mocks.fulfill).not.toHaveBeenCalled();
    });
    it('requests redelivery when the database transaction fails', async () => {
        mocks.fulfill.mockRejectedValueOnce(new Error('rollback'));
        expect((await POST(request())).status).toBe(500);
    });
    it.each(['NEXT_PUBLIC_CF_STAGING', 'NEXT_PUBLIC_CF_PREVIEW'])('blocks both server actions and webhook when %s is set', async flag => {
        vi.stubEnv(flag, '1');
        await expect(createPromptPayCheckoutSession('tier_pro')).rejects.toThrow('เว็บไซต์หลัก');
        expect((await verifyPromptPayTransaction('cs_fixture')).success).toBe(false);
        expect((await POST(request())).status).toBe(403);
        expect(mocks.client).not.toHaveBeenCalled();
        expect(mocks.fulfill).not.toHaveBeenCalled();
        expect(fetch).not.toHaveBeenCalled();
    });
});
