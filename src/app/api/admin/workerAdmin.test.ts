import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as covers } from './article-images/route';
import { GET as reviews, PUT as moderate, DELETE as remove } from './reviews/route';
import { PATCH as editPremium, DELETE as removePremium } from './premium-names/route';

const db = vi.hoisted(() => ({
    getUser: vi.fn(), from: vi.fn(), select: vi.fn(), eq: vi.fn(), order: vi.fn(),
    single: vi.fn(), maybeSingle: vi.fn(), range: vi.fn(), rpc: vi.fn(),
    update: vi.fn(), delete: vi.fn(), createService: vi.fn(),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock('@/lib/sessionClient', () => ({
    createAuthedClient: async () => ({ ...db, auth: { getUser: db.getUser } }),
}));
vi.mock('@/utils/supabaseServer', () => ({
    createClient: async () => ({ ...db, auth: { getUser: db.getUser } }),
}));
vi.mock('@supabase/supabase-js', () => ({ createClient: db.createService }));

const review = (method = 'GET', status = 'approved') => new Request('https://stage.test/api/admin/reviews?id=one', {
    method,
    body: method === 'PUT' ? JSON.stringify({ id: 'one', status }) : undefined,
});

beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('NEXT_PUBLIC_CF_WORKER', '1');
    vi.stubEnv('NEXT_PUBLIC_CF_STAGING', '1');
    vi.stubEnv('NEXT_PUBLIC_CF_PREVIEW', '0');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.test');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'must-never-be-used');
    db.getUser.mockResolvedValue({ data: { user: { id: 'verified' } } });
    for (const fn of [db.from, db.eq, db.order, db.select, db.delete, db.update]) fn.mockReturnValue(db);
    db.single.mockResolvedValue({ data: { role: 'admin' } });
    db.maybeSingle.mockResolvedValue({ data: { role: 'admin' } });
});
afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

describe('Worker admin session', () => {
    it('reads the embedded article manifest even when the legacy preview flag is off', async () => {
        vi.stubGlobal('__CF_ARTICLE_IMAGES__', ['/images/articles/example.png']);
        expect(await (await covers()).json()).toEqual({ success: true, images: ['/images/articles/example.png'] });
        db.single.mockResolvedValue({ data: { role: 'user' } });
        expect((await covers()).status).toBe(403);
    });

    it('does not read reviews or grant rewards to a non-admin', async () => {
        db.single.mockResolvedValue({ data: { role: 'user' } });
        expect((await reviews(review())).status).toBe(403);
        expect((await moderate(review('PUT'))).status).toBe(403);
        expect((await remove(review('DELETE'))).status).toBe(403);
        expect(db.from).not.toHaveBeenCalledWith('reviews');
        expect(db.rpc).not.toHaveBeenCalled();
        expect(db.createService).not.toHaveBeenCalled();
    });

    it('uses the authenticated session for the review list, even if a service key exists', async () => {
        db.range.mockResolvedValue({ data: [{ id: 'one' }], count: 1 });
        const result = await reviews(review());
        expect(result.headers.get('cache-control')).toBe('private, no-store');
        expect(await result.json()).toMatchObject({ success: true, reviews: [{ id: 'one' }] });
        expect(db.from).toHaveBeenCalledWith('reviews');
        expect(db.createService).not.toHaveBeenCalled();
    });

    it('denies approval for a review hidden by RLS, and never reports a filtered delete as successful', async () => {
        db.maybeSingle.mockResolvedValue({ data: null });
        expect((await moderate(review('PUT'))).status).toBe(403);
        expect(db.rpc).not.toHaveBeenCalled();
        db.delete.mockReturnValue({ eq: vi.fn().mockResolvedValue({ count: 0 }) });
        expect((await remove(review('DELETE'))).status).toBe(403);
        expect(db.createService).not.toHaveBeenCalled();
    });

    it('approves a visible review only through the logged-in RPC', async () => {
        db.maybeSingle.mockResolvedValue({ data: { id: 'one' } });
        db.rpc.mockResolvedValue({ data: { success: true } });
        db.single.mockResolvedValueOnce({ data: { role: 'admin' } }).mockResolvedValueOnce({ data: { id: 'one', status: 'approved' } });
        const result = await moderate(review('PUT'));
        expect(result.status).toBe(200);
        expect(db.rpc).toHaveBeenCalledExactlyOnceWith('approve_review', { p_review_id: 'one' });
        expect(db.createService).not.toHaveBeenCalled();
    });

    it('keeps premium updates and removals inside session permissions', async () => {
        db.maybeSingle.mockResolvedValueOnce({ data: { role: 'admin' } })
            .mockResolvedValueOnce({ data: { name: 'กานต์' } })
            .mockResolvedValueOnce({ data: { name: 'กานต์' } })
            .mockResolvedValueOnce({ data: { role: 'admin' } })
            .mockResolvedValueOnce({ data: null });
        db.update.mockReturnValue({ eq: vi.fn().mockResolvedValue({ count: 0 }) });
        const url = 'https://stage.test/api/admin/premium-names';
        const edit = await editPremium(new Request(url, {
            method: 'PATCH', body: JSON.stringify({ id: 12, changes: { meaningDraft: 'ที่รัก' } }),
        }));
        expect(edit.status).toBe(403);
        const removed = await removePremium(new Request(url, { method: 'DELETE', body: JSON.stringify({ id: 12 }) }));
        expect(removed.status).toBe(404);
        expect(db.createService).not.toHaveBeenCalled();
    });
});
