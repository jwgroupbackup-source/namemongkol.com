import { NextRequest } from 'next/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { CookieMethodsServer } from '@supabase/ssr';
import { proxy } from './proxy';

const db = vi.hoisted(() => ({
    auth: { getUser: vi.fn() }, from: vi.fn(), select: vi.fn(), eq: vi.fn(), single: vi.fn(),
    refresh: vi.fn<(cookies: CookieMethodsServer) => void>(),
}));
vi.mock('@supabase/ssr', () => ({
    createServerClient: (_url: string, _key: string, { cookies }: { cookies: CookieMethodsServer }) => {
        db.refresh(cookies);
        return db;
    },
}));

const request = (path: string, options?: ConstructorParameters<typeof NextRequest>[1]) =>
    new NextRequest(new URL(path, 'https://worker.test'), options);

beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_CF_PREVIEW', '0');
    vi.stubEnv('NEXT_PUBLIC_CF_STAGING', '1');
    vi.resetAllMocks();
    db.auth.getUser.mockResolvedValue({ data: { user: { id: 'verified', user_metadata: { role: 'admin' } } } });
    for (const fn of [db.from, db.select, db.eq]) fn.mockReturnValue(db);
    db.single.mockResolvedValue({ data: { role: 'member' } });
});

afterEach(() => { vi.unstubAllEnvs(); });

it.each(['/admin', '/admin.rsc', '/admin/users.rsc', '/admin/reviews', '/api/admin/users', '/admin/users.segments/_tree.segment.rsc'])(
    'protects %s using a verified database profile with preview disabled', async path => {
        const denial = await proxy(request(path));
        expect(denial.status).toBe(403);
        expect(denial.headers.get('cache-control')).toContain('no-store');
        expect(db.from).toHaveBeenCalledWith('user_profiles');
        expect(db.eq).toHaveBeenCalledWith('id', 'verified');
        db.single.mockResolvedValue({ data: { role: 'admin' } });
        expect((await proxy(request(path))).headers.get('x-middleware-next')).toBe('1');
    }
);

it('does not use unverified or stale role data', async () => {
    db.single.mockResolvedValue({ data: { role: 'admin' }, error: { message: 'Unavailable' } });
    expect((await proxy(request('/api/admin/reviews'))).status).toBe(403);
    db.auth.getUser.mockResolvedValue({ data: { user: { id: 'unverified' } }, error: { message: 'Expired' } });
    expect((await proxy(request('/api/admin/reviews'))).status).toBe(401);
    expect(db.single).toHaveBeenCalledTimes(1);
});

it.each(['analysis-results', 'returning-members', 'page-traffic', 'search-console'])(
    'restricts %s to production after verifying admin membership', async slug => {
        db.single.mockResolvedValue({ data: { role: 'admin' } });
        const api = '/api/admin/' + slug;
        for (const path of ['/admin/' + slug, '/admin/' + slug + '.rsc', api]) {
            const denied = await proxy(request(path));
            expect(denied.status).toBe(403);
            expect(denied.headers.get('cache-control')).toContain('no-store');
            if (path === api) {
                expect(await denied.json()).toMatchObject({ success: false, error: expect.stringContaining('สิทธิ์ฝั่งเซิร์ฟเวอร์') });
            } else {
                expect(await denied.text()).toContain('สิทธิ์ฝั่งเซิร์ฟเวอร์');
            }
        }
        expect(db.single).toHaveBeenCalledTimes(3);
        vi.stubEnv('NEXT_PUBLIC_CF_STAGING', '0');
        expect((await proxy(request(api))).headers.get('x-middleware-next')).toBe('1');
    }
);

it('preserves all Supabase cookie chunks and refreshes them for the downstream request', async () => {
    db.refresh.mockImplementation(cookies => cookies.setAll?.([
        { name: 'session.0', value: 'first', options: { path: '/', secure: true } },
        { name: 'session.1', value: 'second', options: { path: '/', secure: true } },
    ]));
    const result = await proxy(request('/profile'));
    expect(result.cookies.get('session.0')?.value).toBe('first');
    expect(result.cookies.get('session.1')?.value).toBe('second');
    expect(result.headers.get('x-middleware-request-cookie')).toContain('session.1=second');
    expect(db.from).not.toHaveBeenCalled();
});

it('clears expired cookies and returns to the admin page after login without RSC parameters', async () => {
    db.auth.getUser.mockResolvedValue({ data: { user: null } });
    db.refresh.mockImplementation(cookies => cookies.setAll?.([
        { name: 'session', value: '', options: { maxAge: 0, path: '/' } },
    ]));
    const result = await proxy(request('/admin/returning-members.rsc?_rsc=test'));
    expect(result.status).toBe(307);
    expect(result.headers.get('location')).toBe('https://worker.test/login?redirect=%2Fadmin%2Freturning-members');
    expect(result.cookies.get('session')?.maxAge).toBe(0);
});

it('delegates only the exact importer POST to its own secret validator', async () => {
    db.auth.getUser.mockResolvedValue({ data: { user: null } });
    const path = '/api/admin/revalidate-public-names';
    const headers = { 'x-revalidate-secret': 'test' };
    expect((await proxy(request(path, { method: 'POST', headers }))).status).toBe(401);
    vi.stubEnv('NEXT_PUBLIC_CF_STAGING', '0');
    expect((await proxy(request(path, { method: 'POST', headers }))).headers.get('x-middleware-next')).toBe('1');
    expect((await proxy(request(path, { method: 'GET', headers }))).status).toBe(401);
    expect((await proxy(request('/api/admin/users', { method: 'POST', headers }))).status).toBe(401);
    expect((await proxy(request(path, { method: 'POST', headers: { ...headers, 'next-action': 'id' } }))).status).toBe(401);
});
