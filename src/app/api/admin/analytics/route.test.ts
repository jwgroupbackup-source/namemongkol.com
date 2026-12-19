import { NextRequest } from 'next/server';
import { beforeEach, expect, it, vi } from 'vitest';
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

it('does not read shop events for anonymous visitors or regular members', async () => {
    client.auth.getUser.mockResolvedValueOnce({ data: { user: null } });
    expect((await GET(request())).status).toBe(401);
    expect(client.from).not.toHaveBeenCalled();
    client.from.mockReturnValueOnce(profile('member'));
    expect((await GET(request())).status).toBe(403);
    expect(client.from).not.toHaveBeenCalledWith('user_action_events');
});

it('returns a private aggregate of outbound product clicks for an admin', async () => {
    const item = shopProducts[0];
    const query = {
        select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), like: vi.fn().mockReturnThis(),
        gte: vi.fn().mockReturnThis(), lt: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(),
        range: vi.fn().mockResolvedValue({
            count: 1, data: [{ button_key: `funnel.shop.search.${item.id}.outbound` }],
        }),
    };
    client.from.mockReturnValueOnce(profile('admin')).mockReturnValueOnce(query);
    const response = await GET(request());
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(client.from).toHaveBeenCalledWith('user_action_events');
    expect(query.select).toHaveBeenCalledWith('button_key', { count: 'exact' });
    expect(query.eq).toHaveBeenCalledWith('event_name', 'click');
    expect(query.like).toHaveBeenCalledWith('button_key', 'funnel.shop.%.outbound');
    expect(await response.json()).toMatchObject({
        success: true, data: { total: 1, products: [{ id: item.id, clicks: 1 }] },
    });
});
