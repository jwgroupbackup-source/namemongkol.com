import { NextRequest } from 'next/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { shopProducts } from '@/data/shopProducts';
import { GET } from './route';

const client = vi.hoisted(() => ({
    auth: { getUser: vi.fn() },
    from: vi.fn(),
}));
vi.mock('@supabase/ssr', () => ({ createServerClient: () => client }));
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [] }) }));

const request = () => new NextRequest('https://example.test/api/admin/analytics?type=shop-clicks&days=7');
const profile = (role: string) => ({
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    single: vi.fn().mockResolvedValue({ data: { role } }),
});

beforeEach(() => {
    client.from.mockReset();
    client.auth.getUser.mockResolvedValue({ data: { user: { id: 'viewer' } } });
});

afterEach(() => vi.restoreAllMocks());

it('does not read shop events for anonymous visitors or regular members', async () => {
    client.auth.getUser.mockResolvedValueOnce({ data: { user: null } });
    expect((await GET(request())).status).toBe(401);
    expect(client.from).not.toHaveBeenCalled();
    client.from.mockReturnValueOnce(profile('member'));
    expect((await GET(request())).status).toBe(403);
    expect(client.from).not.toHaveBeenCalledWith('user_action_events');
});

it('returns a private aggregate of outbound product clicks for an admin', async () => {
    const asOf = '2026-12-21T13:00:00.000Z';
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse(asOf));
    const item = shopProducts[0];
    const event = {
        button_key: `funnel.shop.search.${item.id}.outbound`,
        session_id: 'session-private',
        user_id: 'member-private',
        metadata: { secret: 'sensitive' },
        page_path: '/search?name=sensitive',
    };
    const query = {
        select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), like: vi.fn().mockReturnThis(),
        gte: vi.fn().mockReturnThis(), lt: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(),
        range: vi.fn()
            .mockResolvedValueOnce({ count: 3, data: [{ ...event, created_at: '2026-12-07T13:00:00Z' }] })
            .mockResolvedValueOnce({ count: null, data: [
                { ...event, created_at: '2026-12-14T13:00:00Z' },
                { ...event, created_at: '2026-12-21T12:59:59Z' },
            ] }),
    };
    client.from.mockReturnValueOnce(profile('admin')).mockReturnValueOnce(query).mockReturnValueOnce(query);
    const response = await GET(request());
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(client.from).toHaveBeenCalledWith('user_action_events');
    expect(query.select.mock.calls).toEqual([
        ['button_key, session_id, created_at', { count: 'exact' }],
        ['button_key, session_id, created_at', {}],
    ]);
    expect(query.eq).toHaveBeenCalledWith('event_name', 'click');
    expect(query.like).toHaveBeenCalledWith('button_key', 'funnel.shop.%.outbound');
    expect(query.gte).toHaveBeenCalledWith('created_at', '2026-12-07T13:00:00.000Z');
    expect(query.lt).toHaveBeenCalledWith('created_at', asOf);
    expect(query.order.mock.calls.map(([field]) => field)).toEqual(['created_at', 'id', 'created_at', 'id']);
    expect(query.range.mock.calls).toEqual([[0, 499], [1, 500]]);
    const result = await response.json();
    expect(result).toMatchObject({
        success: true, data: { total: 2, sessions: 1, previousTotal: 1, previousSessions: 1, asOf },
    });
    expect(result.data.products).toHaveLength(shopProducts.length);
    expect(result.data.products[0]).toMatchObject({
        id: item.id, clicks: 2, sessions: 1, previousClicks: 1, previousSessions: 1,
        lastClickAt: '2026-12-21T12:59:59.000Z',
    });
    expect(JSON.stringify(result)).not.toMatch(/private|sensitive|session_id|user_id|button_key|affiliate|funnel\.shop/);
});
