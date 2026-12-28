import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as aura } from '@/app/api/analyze-aura/route';
import { POST as palm } from '@/app/api/analyze-palm/route';
import { POST as phone } from '@/app/api/analyze-phone-ai/route';
import { submitPaidAnalysis, type PaidAnalysis } from './paidAnalysis';
import { withPaidService } from './paidServiceServer';

const mocks = vi.hoisted(() => {
    const profile = { credits: 30, welcome_credits: 0 };
    const history = vi.fn();
    const from = (table: string) => {
        const chain = {
            select: () => chain, eq: () => chain,
            maybeSingle: async () => ({ data: table === 'user_profiles' ? profile : history(), error: null }),
        };
        return chain;
    };
    return {
        user: { id: 'member', is_anonymous: false } as { id: string; is_anonymous: boolean } | null,
        key: vi.fn(), profile, history,
        client: { from, rpc: vi.fn() }, service: { from, rpc: vi.fn() },
    };
});
vi.mock('./comparisonReportServer', () => ({
    reportAuth: async () => ({ user: mocks.user, client: mocks.client }),
    reportService: () => mocks.service,
    reportResponse: (data: unknown) => Response.json(data),
    reportFailure: (status: number, error: string) => Response.json({ success: false, error }, { status }),
}));
vi.mock('./creditServiceKey', () => ({ creditServiceKey: mocks.key }));
vi.mock('@/utils/supabase', () => ({ supabase: {} }));

const requestId = '10000000-0000-4000-8000-000000000001';
const inputs = { aura: { name: 'ชื่อ', purpose: 'self', gender: 'female' }, palm: { imageBase64: 'abc' }, 'phone-ai': {} };
const successful = {
    aura: { success: true, data: { archetype: 'sample', imageSource: 'generated', imageUrl: 'https://example.test/a.png' } },
    palm: { scores: { love: 70 }, line_analysis: { life_line: { description: 'อ่านได้' } }, summary: 'สำเร็จ' },
    'phone-ai': { success: true, analysis: { verdict: 'สำเร็จ' } },
};
const services = [['aura', 10, aura], ['palm', 20, palm], ['phone-ai', 10, phone]] as const;

function request(service: PaidAnalysis, cost: number, balance = 30, input: object = inputs[service]) {
    return new Request('https://example.test/api/analyze-' + service, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-NM-Account': 'member',
            'X-NM-Confirmed-Cost': String(cost), 'X-NM-Expected-Balance': String(balance) },
        body: JSON.stringify({ ...input, requestId }),
    });
}

beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_CF_PREVIEW', '1');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    vi.stubEnv('GEMINI_API_KEY', 'unit-test-only');
    vi.stubGlobal('fetch', vi.fn(() => { throw new Error('Unexpected network call'); }));
    mocks.user = { id: 'member', is_anonymous: false };
    mocks.profile.credits = 30;
    mocks.key.mockResolvedValue('mock');
    mocks.client.rpc.mockResolvedValue({ error: null });
    mocks.service.rpc.mockImplementation(async (_, { p_result }) => ({
        data: { status: 'completed', result: p_result, remaining_credits: 10 }, error: null,
    }));
});

afterEach(() => {
    vi.resetAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

describe.each(services)('preview %s', (service, cost, route) => {
    it('requires a real account before looking up keys or sending data', async () => {
        mocks.user = null;
        expect((await route(new Request('https://example.test/', { method: 'POST', body: '{}' }))).status).toBe(401);
        mocks.user = { id: 'member', is_anonymous: true };
        expect((await route(request(service, cost))).status).toBe(401);
        expect(mocks.key).not.toHaveBeenCalled();
        expect(fetch).not.toHaveBeenCalled();
    });

    it('submits the confirmed cost and balance with the correct endpoint', async () => {
        const send = vi.fn<(url: string, init: RequestInit) => Promise<Response>>().mockResolvedValue(Response.json({}));
        vi.stubGlobal('fetch', send);
        await submitPaidAnalysis(service, 'member', 30, {}, new AbortController().signal);
        const [url, init] = send.mock.calls[0];
        expect(url).toBe('/api/analyze-' + service);
        const headers = new Headers(init.headers);
        expect(headers.get('x-nm-account')).toBe('member');
        expect(headers.get('x-nm-confirmed-cost')).toBe(String(cost));
        expect(headers.get('x-nm-expected-balance')).toBe('30');
    });

    it('rejects a changed account, price, balance or insufficient credit before AI', async () => {
        const generate = vi.fn();
        const changed = request(service, cost);
        changed.headers.set('x-nm-account', 'other');
        expect((await withPaidService(changed, service, generate)).status).toBe(409);
        expect((await withPaidService(request(service, 0), service, generate)).status).toBe(400);
        expect((await withPaidService(request(service, cost, 40), service, generate)).status).toBe(409);
        mocks.profile.credits = cost - 1;
        expect((await withPaidService(request(service, cost), service, generate)).status).toBe(402);
        expect(generate).not.toHaveBeenCalled();
    });

    it('does not charge for failures, invalid output, cancelled requests or balance changes during AI', async () => {
        const invalid = service === 'aura' ? { success: true, data: { ...successful.aura.data, imageSource: 'placeholder' } }
            : service === 'palm' ? { isValidHand: false } : { success: true, analysis: {} };
        for (const generated of [Response.json({ error: 'failed' }, { status: 502 }), Response.json(invalid), new Response('invalid')]) {
            const response = await withPaidService(request(service, cost), service, async () => generated);
            expect(response.ok).toBe(false);
        }
        const controller = new AbortController();
        const cancelled = new Request(request(service, cost), { signal: controller.signal });
        const aborted = await withPaidService(cancelled, service, async () => {
            controller.abort();
            return Response.json(successful[service]);
        });
        expect(aborted.ok).toBe(false);
        const changed = await withPaidService(request(service, cost), service, async () => {
            mocks.profile.credits--;
            return Response.json(successful[service]);
        });
        expect(changed.status).toBe(409);
        expect(mocks.client.rpc).not.toHaveBeenCalled();
        expect(mocks.service.rpc).not.toHaveBeenCalled();
    });

    it('charges only once after a valid result and recovers saved receipts without another charge', async () => {
        const generate = vi.fn(async () => Response.json(successful[service]));
        const result = await withPaidService(request(service, cost), service, generate);
        expect(await result.json()).toMatchObject(successful[service]);
        if (service === 'phone-ai') {
            expect(mocks.client.rpc).toHaveBeenCalledWith('deduct_credits', { amount: 10 });
            expect(mocks.client.rpc).toHaveBeenCalledTimes(1);
            expect(mocks.service.rpc).not.toHaveBeenCalled();
            return;
        }
        const hash = createHash('sha256').update(JSON.stringify(inputs[service])).digest('hex');
        expect(mocks.service.rpc).toHaveBeenCalledWith('complete_paid_service', {
            p_service_key: service, p_result: successful[service], p_user_id: 'member', p_input_hash: hash, p_request_id: requestId,
        });
        mocks.profile.credits = 0;
        mocks.history.mockReturnValue({ input_hash: hash, service_key: service, result: successful[service] });
        expect((await withPaidService(request(service, cost, 0), service, generate)).ok).toBe(true);
        expect(mocks.service.rpc).toHaveBeenCalledTimes(1);
        expect(mocks.client.rpc).not.toHaveBeenCalled();
        expect(generate).toHaveBeenCalledTimes(1);
    });
});

it('withholds a phone result on a failed debit and never double charges the production client', async () => {
    const generate = async () => Response.json(successful['phone-ai']);
    mocks.client.rpc.mockResolvedValue({ error: { message: 'failed' } });
    const failed = await withPaidService(request('phone-ai', 10), 'phone-ai', generate);
    expect(failed.status).toBe(503);
    expect(await failed.json()).not.toHaveProperty('analysis');
    vi.stubEnv('NEXT_PUBLIC_CF_PREVIEW', '0');
    expect((await withPaidService(request('phone-ai', 10), 'phone-ai', generate)).ok).toBe(true);
    expect(mocks.client.rpc).toHaveBeenCalledTimes(1);
});

function providerResponse(data: unknown) {
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(data) }] } }] });
}

it('runs the phone POST through the provider parser and returns a paid result', async () => {
    const data = {
        alignment: { content: 'งาน' }, hidden_potential: { content: 'จุดเด่น' },
        strategy: { content: 'คำแนะนำ' }, verdict: 'สรุป',
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(providerResponse(data)));
    const response = await phone(request('phone-ai', 10, 30, {
        phoneNumber: '000-000-0000', profession: 'พนักงาน', grade: 'A', totalScore: 80, stats: {},
        pairs: [{ pair: '00', level: 1, title: 'ทดสอบ' }],
    }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true, analysis: data, charged: 10 });
    expect(mocks.client.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.service.rpc).not.toHaveBeenCalled();
});

it('runs the palm POST with a compressed image and refuses unreadable palms', async () => {
    const data = { ...successful.palm, strengths: ['ตัวอย่าง'] };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(providerResponse(data))
        .mockResolvedValueOnce(providerResponse({ isValidHand: false })));
    const response = await palm(request('palm', 20, 30, { imageBase64: 'data:image/jpeg;base64,YWJj' }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject(data);
    const invalid = request('palm', 20, 30, { imageBase64: 'data:image/jpeg;base64,ZGVm' });
    invalid.headers.set('cf-connecting-ip', '192.0.2.2');
    expect((await palm(invalid)).status).toBe(422);
    expect(mocks.service.rpc).toHaveBeenCalledTimes(1);
});

it('charges the aura POST only when both the generated text and image are ready', async () => {
    const generatedImage = { inlineData: { mimeType: 'image/png', data: 'YWJj' } };
    vi.stubGlobal('fetch', vi.fn()
        .mockResolvedValueOnce(providerResponse({ archetype: 'นักคิด', personalityTraits: ['คิด', 'อ่าน', 'เขียน'], vibeAnalysis: 'ทดสอบ' }))
        .mockResolvedValueOnce(Response.json({ candidates: [{ content: { parts: [generatedImage] } }] }))
        .mockResolvedValueOnce(providerResponse({})));
    const response = await aura(request('aura', 10));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true, data: { archetype: 'นักคิด', imageSource: 'generated' } });
    const invalid = request('aura', 10);
    invalid.headers.set('cf-connecting-ip', '192.0.2.3');
    expect((await aura(invalid)).status).toBe(502);
    expect(mocks.service.rpc).toHaveBeenCalledTimes(1);
});
