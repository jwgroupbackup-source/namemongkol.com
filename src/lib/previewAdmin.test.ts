import { NextRequest } from 'next/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { proxy } from '@/proxy';
import { GET as readUsers, PUT as updateUser } from '@/app/api/admin/users/route';
import { GET as readSettings } from '@/app/api/admin/preview-settings/route';
import { GET as readContent } from '@/app/api/admin/preview-content/route';
import { GET as readImageList } from '@/app/api/admin/article-images/route';
import { safeAuthRedirect } from './authRedirect';
import { previewAdminPages, previewAdminApis } from './previewRoutes';

const db = vi.hoisted(() => ({
    getUser: vi.fn(), from: vi.fn(), select: vi.fn(), eq: vi.fn(),
    single: vi.fn(), order: vi.fn(), range: vi.fn(), in: vi.fn(),
}));
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [], set: vi.fn() }) }));
vi.mock('@supabase/ssr', () => ({
    createServerClient: () => ({ auth: { getUser: db.getUser }, from: db.from }),
}));

const request = (path: string) => new NextRequest('https://preview.test' + path);

beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_CF_PREVIEW', '1');
    vi.clearAllMocks();
    db.getUser.mockResolvedValue({ data: { user: { id: 'verified-id', user_metadata: { role: 'admin' } } } });
    for (const fn of [db.from, db.select, db.eq, db.range]) fn.mockReturnValue(db);
    db.single.mockResolvedValue({ data: { role: 'admin' } });
    db.order.mockResolvedValue({ data: [{ id: 'sample' }], count: 1 });
    db.in.mockResolvedValue({ data: [{ key: 'payment_gateway', value: 'stripe' }] });
});
afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
});

it.each([
    ['articles', 'articles', 'id,title,slug,category,date,cover_image'],
    ['wallpapers', 'wallpapers', 'id,name,day,tags,image,premium'],
    ['phone-meanings', 'phone_pair_meanings', 'pair,grade,title,description,tags'],
])('limits the %s preview to fields on the admin list', async (view, table, fields) => {
    const result = await readContent(request('/api/admin/preview-content?view=' + view));
    expect(result.status).toBe(200);
    expect(result.headers.get('cache-control')).toBe('private, no-store');
    expect(db.from).toHaveBeenLastCalledWith(table);
    expect(db.select).toHaveBeenLastCalledWith(fields);
    expect(await result.json()).toEqual({success:true, data:[{id:'sample'}]});
});

it('uses the build-time cover list and never selects an arbitrary resource', async () => {
    vi.stubGlobal('__CF_ARTICLE_IMAGES__', ['/images/articles/cover.png']);
    expect(await (await readImageList()).json()).toEqual({success:true,images:['/images/articles/cover.png']});
    expect((await readContent(request('/api/admin/preview-content?view=other'))).status).toBe(400);
    expect(db.from).not.toHaveBeenCalledWith('other');
    db.order.mockResolvedValueOnce({error:{message:'offline'}});
    expect((await readContent(request('/api/admin/preview-content?view=articles'))).status).toBe(503);
});

it.each(previewAdminPages)('preserves %s for a signed-out admin', async path => {
    db.getUser.mockResolvedValue({ data: { user: null } });
    const result = await proxy(request(path));
    expect(result.status).toBe(307);
    const target = new URL(result.headers.get('location')!);
    expect(target.pathname).toBe('/login');
    expect(target.searchParams.get('redirect')).toBe(path);
    expect(safeAuthRedirect(path)).toBe(path);
    expect(db.from).not.toHaveBeenCalled();
});

it('does not return data without a session', async () => {
    db.getUser.mockResolvedValue({ data: { user: null } });
    expect((await readUsers(request('/api/admin/users'))).status).toBe(401);
    expect((await readSettings()).status).toBe(401);
    expect(db.from).not.toHaveBeenCalled();
});

it.each([{ data: { role: 'user' } }, { data: null, error: { message: 'Unavailable' } }])(
    'denies page and API access unless the database confirms admin membership', async profile => {
        db.single.mockResolvedValue(profile);
        for (const path of [...previewAdminPages, ...previewAdminApis]) {
            expect((await proxy(request(path))).status).toBe(403);
        }
        expect((await readUsers(request('/api/admin/users'))).status).toBe(403);
        expect((await readSettings()).status).toBe(403);
        expect((await readContent(request('/api/admin/preview-content?view=articles'))).status).toBe(403);
        expect((await readImageList()).status).toBe(403);
        expect(db.eq).toHaveBeenCalledWith('id', 'verified-id');
        expect(db.from).not.toHaveBeenCalledWith('app_settings');
        expect(db.order).not.toHaveBeenCalled();
    }
);

it('allows admin reads of only the displayed fields and blocks edits', async () => {
    for (const path of [...previewAdminPages, ...previewAdminApis]) {
        expect((await proxy(request(path))).headers.get('x-middleware-next')).toBe('1');
    }
    const users = await readUsers(request('/api/admin/users'));
    expect(await users.json()).toMatchObject({ users: [{ id: 'sample' }], total: 1 });
    expect(db.select.mock.calls.some(([fields]) => fields === '*' || fields.includes('line_user_id'))).toBe(false);
    expect((await readSettings()).status).toBe(200);
    expect(db.in.mock.calls[0][1]).toContain('payment_gateway');
    expect(db.in.mock.calls[0][1]).not.toContain('gemini_api_key');
    expect(db.from).not.toHaveBeenCalledWith('app_secrets');
    expect((await updateUser(request('/api/admin/users'))).status).toBe(405);
    expect(safeAuthRedirect('/admin/settings/other')).toBe('/');
    expect(safeAuthRedirect('/admin/articles')).toBe('/admin/articles');
    expect(safeAuthRedirect('/admin/slips')).toBe('/');
});

it('keeps the preview settings endpoint disabled outside Cloudflare preview', async () => {
    vi.stubEnv('NEXT_PUBLIC_CF_PREVIEW', '0');
    expect((await readSettings()).status).toBe(404);
    expect(db.from).not.toHaveBeenCalled();
});
