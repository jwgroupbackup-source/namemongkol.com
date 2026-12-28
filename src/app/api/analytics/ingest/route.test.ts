import { NextRequest } from 'next/server';
import { beforeEach, expect, it, vi } from 'vitest';
import { POST } from './route';

const mocks = vi.hoisted(() => ({ createClient: vi.fn(), insert: vi.fn() }));
vi.mock('@/utils/supabaseServer', () => ({ createClient: mocks.createClient }));
beforeEach(() => {
    vi.clearAllMocks();
    mocks.createClient.mockResolvedValue({ from: () => ({ insert: mocks.insert }) });
    mocks.insert.mockResolvedValue({ error: null });
});

function request(agent: string) {
    return new NextRequest('https://www.namemongkol.com/api/analytics/ingest', {
        method: 'POST',
        headers: { 'user-agent': agent, 'content-type': 'application/json' },
        body: JSON.stringify({ events: [{
            event_name: 'click', button_key: 'funnel.shop.home.20475868239.outbound',
            page_path: '/', session_id: 'demo',
        }] }),
    });
}

it('ignores bot traffic before reading the body or loading a Supabase session', async () => {
    const req = request('Mozilla/5.0 (compatible; meta-externalagent/1.1)');
    const response = await POST(req);
    expect(req.bodyUsed).toBe(false);
    expect(response.status).toBe(204);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(mocks.createClient).not.toHaveBeenCalled();
});

it('counts shop opens inside social app browsers', async () => {
    const response = await POST(request('Mozilla/5.0 (iPhone) Mobile [FBAN/FBIOS]'));
    expect(await response.json()).toEqual({ success: true, inserted: 1 });
    expect(mocks.insert).toHaveBeenCalledWith([expect.objectContaining({
        button_key: 'funnel.shop.home.20475868239.outbound',
    })]);
});

it.each(['dnt', 'sec-gpc'])('skips %s requests before opening a database session', async header => {
    const req = request('Mobile Safari');
    req.headers.set(header, '1');
    const response = await POST(req);
    expect(response.status).toBe(204);
    expect(req.bodyUsed).toBe(false);
    expect(mocks.createClient).not.toHaveBeenCalled();
});

it('inserts one organic arrival and one anonymous article read together without merging their identities', async () => {
    const base = { session_id: 'tab-a', page_path: '/articles/abc' };
    const events = [
        { ...base, event_name: 'click', button_key: 'funnel.organic_landing', user_id: 'member-a' },
        { ...base, event_name: 'view', button_key: 'articles.detail.view', user_id: null, metadata: { slug: 'abc' } },
    ];
    const response = await POST(new NextRequest('https://www.namemongkol.com/api/analytics/ingest', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ events }),
    }));
    expect(await response.json()).toEqual({ success: true, inserted: 2 });
    expect(mocks.insert).toHaveBeenCalledOnce();
    expect(mocks.insert).toHaveBeenCalledWith(events.map(event => expect.objectContaining(event)));
});
