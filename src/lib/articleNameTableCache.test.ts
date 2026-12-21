import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { articles } from '@/data/articles';
import { enhanceNameArticleTables } from './articleNameTables';
import { hasArticleNameTable, visibleArticleNameRows } from './articleNameTableRows';
import { getVisibleNameArticle, revalidateNameTableArticles } from './articleNameTableCache';

type CacheRead = () => Promise<unknown>;
const { withdrawals, meanings, tag, cache } = vi.hoisted(() => ({
    withdrawals: vi.fn(), meanings: vi.fn(), tag: vi.fn(), cache: vi.fn<(fn: CacheRead, key: string[]) => CacheRead>(fn => fn),
}));
vi.mock('next/cache', () => ({ revalidateTag: tag, unstable_cache: cache }));
vi.mock('server-only', () => ({}));
vi.mock('./nameVisibility', async importOriginal => ({
    ...await importOriginal<typeof import('./nameVisibility')>(),
    getWithdrawnNames: withdrawals,
}));
vi.mock('./nameMeaningCatalog', () => ({ getMeaningDiscoveryEntries: meanings }));

const monday = articles.find(a => a.slug === 'monday-girl-names-2569-no-sara')!;
const sunday = articles.find(a => a.slug === 'sunday-boy-names-2569-avoid-kalakini')!;
const table = '<table><tr><th>ชื่อจริง</th><th>ความหมาย</th></tr><tr><td>ดาว</td><td>แสง</td></tr><tr><td>ดวงดาว</td><td>ดาว</td></tr></table>';
const custom = { ...monday, slug: 'new-baby-guide', content: table };

function mockDb(data: { slug: string; content: string }[] | null) {
    const builder = {
        from: vi.fn().mockReturnThis(), select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(), ilike: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(),
        range: vi.fn().mockResolvedValue({ data, error: data ? null : { code: 'lookup-failed' } }),
    };
    return builder as unknown as SupabaseClient;
}

describe('visibility of recommended personal names in articles', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        withdrawals.mockResolvedValue(new Set(['ดรัณ']));
        meanings.mockResolvedValue([]);
    });

    it('removes both occurrences before serializing rows and computing distinct, group and day counts', async () => {
        const { article, meanings: entries } = await getVisibleNameArticle(monday);
        const visible = enhanceNameArticleTables(article.content, article.slug, entries);
        expect(visible.total).toBe(398);
        expect(visible.unique).toBe(347);
        expect(visible.groups.reduce((sum, item) => sum + item.count, 0)).toBe(398);
        expect(visible.html.match(/data-name-suitable="true"/g)).toHaveLength(visible.suitable);
        expect(visible.html.match(/class="name-table-analysis"/g)).toHaveLength(398);
        expect(visible.html).not.toMatch(/>ดรัณ<|data-name-search="ดรัณ /);
        expect(article.title).toContain('398 ไอเดีย');
        expect(article.metaDescription).toContain('398 รายการ');
        for (const group of visible.groups) {
            expect(article.toc?.find(item => item.id === group.id)?.title).toContain(`(${group.count} ชื่อ)`);
        }
        expect(monday.content.match(/>ดรัณ</g)).toHaveLength(2);
        expect(monday.title).toContain('400 ไอเดีย');
        expect(cache).toHaveBeenCalledWith(expect.any(Function), expect.any(Array), {
            revalidate: 3600, tags: ['article-name-tables', `name-table:${monday.slug}`],
        });
    });

    it('keeps missing optional meanings separate from withdrawals and renumbers the Sunday rows continuously', async () => {
        withdrawals.mockResolvedValue(new Set(['ธนเดช']));
        meanings.mockRejectedValueOnce(new Error('optional enrichment unavailable'));
        const { article, meanings: entries } = await getVisibleNameArticle(sunday);
        const visible = enhanceNameArticleTables(article.content, article.slug, entries);
        expect(visible).toMatchObject({ total: 179, unique: 179, suitable: 179 });
        expect([...visible.html.matchAll(/data-name-field="number">(\d+)</g)].map(m => Number(m[1])))
            .toEqual(Array.from({ length: 179 }, (_, i) => i + 1));
        expect(article.metaTitle).toContain('179 ชื่อ');
        withdrawals.mockRejectedValueOnce(new Error('withdrawal list unavailable'));
        await expect(getVisibleNameArticle(sunday)).rejects.toThrow('withdrawal list unavailable');
    });

    it('stores only matches for that content revision even after a large replacement', async () => {
        withdrawals.mockResolvedValue(new Set(['ดาว', ...Array.from({ length: 12000 }, (_, i) => `test-${i}`)]));
        await getVisibleNameArticle(custom);
        const [read, key] = cache.mock.calls[0];
        await expect(read()).resolves.toEqual({ withdrawn: ['ดาว'], meanings: [] });
        await getVisibleNameArticle({ ...custom, content: table.replace('ดาว', 'ดารา') });
        const [readRevised, newKey] = cache.mock.calls[1];
        expect(newKey).not.toEqual(key);
        await expect(readRevised()).resolves.toEqual({ withdrawn: [], meanings: [] });
    });

    it('filters exact names in non-enhanced and mixed-format tables, not prose, meanings, pets or unrelated numbers', async () => {
        withdrawals.mockResolvedValue(new Set(['ดาว']));
        const { article } = await getVisibleNameArticle({ ...custom, content: '<p>ดาว</p>' + table });
        expect(article.content).toContain('<p>ดาว</p>');
        expect(article.content).not.toContain('<td>แสง</td>');
        expect(article.content).toContain('<td>ดวงดาว</td><td>ดาว</td>');
        expect(hasArticleNameTable({ ...custom, content: table.replace('ดาว', 'ดา\u200Bว') }, new Set(['ดาว']))).toBe(true);
        expect(meanings).not.toHaveBeenCalled();
        const lucky = articles.find(a => a.slug === 'lucky-names-for-2026-grade-a-plus')!;
        expect(visibleArticleNameRows(lucky, new Set(['ธนภัทร'])).content).not.toContain('>ธนภัทร</strong>');
        for (const unrelated of [
            { ...custom, slug: 'pet-names' },
            { ...custom, content: table.replace('ชื่อจริง', 'คู่เลข') },
        ]) {
            expect((await getVisibleNameArticle(unrelated)).article).toBe(unrelated);
        }
        expect(withdrawals).toHaveBeenCalledTimes(1);
        expect(hasArticleNameTable(custom, new Set(['แสง']))).toBe(false);
    });

    it('expires matching local and database tables on hide or restore, not other articles', async () => {
        const db = mockDb([{ slug: 'db-article', content: table.replace('ดาว', 'ดรัณ') }, custom]);
        await revalidateNameTableArticles(db, [' ดรัณ ']);
        expect(tag).toHaveBeenCalledWith(`name-table:${monday.slug}`, { expire: 0 });
        expect(tag).toHaveBeenCalledWith('name-table:db-article', { expire: 0 });
        expect(tag.mock.calls.map(([name]) => name)).not.toContain(`name-table:${custom.slug}`);
        expect(tag.mock.calls.every(([name]) => name.startsWith('name-table:'))).toBe(true);
    });

    it('expires only the family of article name tables on replacement or database failure', async () => {
        const db = mockDb(null);
        await revalidateNameTableArticles(db);
        expect(db.from).not.toHaveBeenCalled();
        await revalidateNameTableArticles(db, ['ดาว']);
        expect(tag.mock.calls).toEqual(Array(2).fill(['article-name-tables', { expire: 0 }]));
    });
});
