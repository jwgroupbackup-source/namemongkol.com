import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from './route';

const { createClient, articles, tag, path } = vi.hoisted(() => ({
    createClient: vi.fn(), articles: vi.fn(), tag: vi.fn(), path: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('@/utils/supabaseServer', () => ({ createClient }));
vi.mock('@/lib/publicNames', () => ({ queryAllPublicNames: vi.fn() }));
vi.mock('@/lib/articleNameTableCache', () => ({ revalidateNameTableArticles: articles }));
vi.mock('next/cache', () => ({ revalidateTag: tag, revalidatePath: path }));

const record = (id: string, name: string, reason: string | null = null) => ({
    id, name, publication_status: reason ? 'hidden' : 'published',
    publication_reason: reason, meaning_status: 'approved', meaning: 'reviewed',
});
type Row = ReturnType<typeof record>;
const catalog = () => [
    record('1', 'กมล'), record('2', 'ธนกร'), record('3', 'อรุณ', 'manual'),
    record('4', 'เมฆ', 'catalog-replacement'),
];
let rows: Row[];
let role: string;
let failWrite: boolean;

// Keep state across calls to check what a subsequent import can actually reveal.
const db = {
    auth: { getUser: async () => ({ data: { user: { id: 'editor' } } }) },
    from(table: string) {
        if (table === 'user_profiles') return {
            select: () => ({ eq: () => ({ single: async () => ({ data: { role } }) }) }),
        };
        expect(table).toBe('auspicious_names');
        return {
            select: () => ({ order: () => ({ range: async () => ({ data: structuredClone(rows) }) }) }),
            upsert(batch: Partial<Row>[], options: { ignoreDuplicates?: boolean }) {
                const added: Row[] = [];
                if (!failWrite) for (const item of batch) {
                    const old = rows.find(row => row.name === item.name);
                    if (old && options.ignoreDuplicates) continue;
                    const row = old ?? record(String(rows.length + 1), item.name!);
                    Object.assign(row, item);
                    if (!old) rows.push(row);
                    added.push(row);
                }
                const result = { data: added, error: failWrite ? new Error('write failed') : null };
                return { ...result, select: () => result };
            },
            update(patch: Partial<Row>) {
                let matched = rows;
                const query = {
                    eq(key: keyof Row, value: string) {
                        matched = matched.filter(row => row[key] === value);
                        return query;
                    },
                    in(key: keyof Row, values: string[]) {
                        matched = matched.filter(row => values.includes(String(row[key])));
                        return query;
                    },
                    select() {
                        if (!failWrite) matched.forEach(row => Object.assign(row, patch));
                        const error = failWrite ? new Error('write failed') : null;
                        return { data: matched, error, single: () => ({ data: matched[0], error }) };
                    },
                };
                return query;
            },
        };
    },
};

const submit = (body: object) => POST(new Request('https://example.test/api/admin/names', {
    method: 'POST', body: JSON.stringify(body),
}));
const hide = { action: 'set_name_publication', id: '1', publicationStatus: 'hidden', publicationReason: 'manual' };
beforeEach(() => {
    rows = catalog();
    role = 'admin';
    failWrite = false;
    createClient.mockResolvedValue(db);
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.restoreAllMocks(); vi.clearAllMocks(); });

describe('public name withdrawal', () => {
    it('immediately expires the public pages and targets the persisted name in article tables', async () => {
        expect((await submit({ ...hide, name: 'untrusted' })).status).toBe(200);
        expect(rows[0].publication_status).toBe('hidden');
        expect(tag).toHaveBeenCalledWith('public-names', { expire: 0 });
        expect(tag).toHaveBeenCalledWith('premium-names', { expire: 0 });
        expect(path).toHaveBeenCalledWith('/search');
        expect(articles).toHaveBeenCalledWith(db, ['กมล']);
    });

    it('does not invalidate for unauthorized, reserved or failed updates', async () => {
        role = 'user';
        expect((await submit(hide)).status).toBe(403);
        role = 'admin';
        expect((await submit({ ...hide, publicationReason: 'catalog-replacement' })).status).toBe(400);
        failWrite = true;
        expect((await submit(hide)).status).toBe(500);
        expect(rows).toEqual(catalog());
        expect(tag).not.toHaveBeenCalled();
        expect(articles).not.toHaveBeenCalled();
    });

    it('withdraws only missing published names and keeps editorial decisions when replacing', async () => {
        const result = await submit({ mode: 'replace', names: ['กมล', 'อรุณ', 'เมฆ', 'ดาว'] });
        expect(result.status).toBe(200);
        expect(rows[0]).toEqual(catalog()[0]);
        expect(rows[1]).toMatchObject({ publication_status: 'hidden', publication_reason: 'catalog-replacement' });
        expect(rows[2]).toEqual(catalog()[2]);
        expect(rows[3].publication_status).toBe('published');
        expect(rows[4].name).toBe('ดาว');
        expect(articles).toHaveBeenCalledExactlyOnceWith(db, ['ธนกร']);
    });

    it('can append formerly removed entries without restoring manually hidden names or purging', async () => {
        expect((await submit({ mode: 'append', names: ['อรุณ', 'เมฆ', 'ดาว'] })).status).toBe(200);
        expect(rows[2]).toEqual(catalog()[2]);
        expect(rows[3].publication_status).toBe('published');
        expect(rows[4].name).toBe('ดาว');
        expect(articles).not.toHaveBeenCalled();
        expect(tag).not.toHaveBeenCalled();
    });

    it('keeps the previous catalog when inserting the replacement fails', async () => {
        failWrite = true;
        expect((await submit({ mode: 'replace', names: ['ดาว'] })).status).toBe(500);
        expect(rows).toEqual(catalog());
        expect(tag).not.toHaveBeenCalled();
    });
});
