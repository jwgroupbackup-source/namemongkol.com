import { readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { articles } from '@/data/articles';
import { articleFaqs, topicClusters } from '@/app/articles/topicClusters';
import { articleCatalog, resolveArticle, type PublishedArticleRow } from './articlePublication';
import { ARTICLE_REDIRECT_MAP, isRedirectedArticleSlug } from './articleRedirects';
import { isArticlePlaceholder, normalizeArticleBody } from './articleValidation';

const sunday = 'sunday-boy-names-2569-avoid-kalakini';
const dbOnly: PublishedArticleRow = {
    id: 'new-guide',
    slug: 'palmistry-history-science-culture',
    title: 'ประวัติศาสตร์การดูลายมือ',
    excerpt: 'ตัวอย่างบทนำ',
    date: '2026-01-01',
    author: 'NameMongkol',
    category: 'โหราศาสตร์',
    cover_image: '/images/articles/หลักการดูลายมือ.webp',
};

describe('published article resolution', () => {
    it('resolves local covers with the exact filename casing used on production servers', () => {
        for (const article of articleCatalog([])) {
            if (!article.coverImage.startsWith('/images/')) continue;
            const file = decodeURIComponent(article.coverImage);
            const folder = path.join(process.cwd(), 'public', path.dirname(file));
            // existsSync alone would accept the wrong case on Windows.
            expect(readdirSync(folder), article.slug).toContain(path.basename(file));
        }
    });

    it('uses separate covers for both guides with offline data or the old shared placeholder', () => {
        const covers = [
            ['what-is-name-analysis', '/images/articles/What-is-name-analysis.webp'],
            ['namemongkol-number-pairs', '/images/articles/name-numerology-hidden-number-pairing.webp'],
        ];
        for (const [slug, expected] of covers) {
            const stale = { ...dbOnly, slug, cover_image: '/images/articles/what-is-name-analysis.webp' };
            expect(resolveArticle(slug)?.coverImage).toBe(expected);
            expect(resolveArticle(slug, stale)?.coverImage).toBe(expected);
            expect(resolveArticle(slug, { ...stale, cover_image: '/images/articles/custom.webp' })?.coverImage)
                .toBe('/images/articles/custom.webp');
        }
    });

    it('keeps anchors while demoting repeated page headings and resolving internal legacy links', () => {
        const html = '<h1 id="example">ตัวอย่าง</h1><a href="/articles/numerology-guide?via=post#four">อ่านต่อ</a>';
        expect(normalizeArticleBody(html)).toBe('<h2 id="example">ตัวอย่าง</h2><a href="/articles/numerology-0-9-power-guide?via=post#four">อ่านต่อ</a>');
        const external = '<a href="https://example.org/articles/numerology-guide">ภายนอก</a>';
        expect(normalizeArticleBody(external)).toBe(external);
        expect(normalizeArticleBody(`<a href="/articles/${encodeURIComponent('อาจารย์ณัฐ')}">`))
            .toBe('<a href="/articles/auspicious-names-by-birthday-2026">');
    });

    it('keeps all original Sunday names when an import replaced the fields with slugs', () => {
        const row = { ...dbOnly, slug: sunday, title: sunday, category: sunday, excerpt: sunday, content: sunday };
        const resolved = resolveArticle(sunday, row);
        expect(resolved?.content).toContain('<table');
        expect(resolved?.title).toContain('อาทิตย์');
        expect(articleCatalog([row]).find(a => a.slug === sunday)).toEqual(resolved);
    });

    it('distinguishes a lightweight card from a genuinely empty or corrupted body', () => {
        expect(resolveArticle(dbOnly.slug, dbOnly)?.title).toBe(dbOnly.title);
        for (const content of [null, '', ' <p>&nbsp;<br/></p>', '<!--empty-->\u200b', dbOnly.slug]) {
            expect(isArticlePlaceholder(dbOnly.slug, content)).toBe(true);
            expect(resolveArticle(dbOnly.slug, { ...dbOnly, content })).toBeNull();
        }
        const slug = 'pet-names';
        const local = resolveArticle(slug);
        expect(local).toBeTruthy();
        expect(resolveArticle(slug, { ...dbOnly, slug, content: '<p><br></p>' })).toEqual(local);
        expect(resolveArticle(slug, { ...dbOnly, slug, content: 'เนื้อหาใหม่' })?.content).toBe('เนื้อหาใหม่');
    });

    it('uses one canonical destination without exposing the broken or duplicate URLs', () => {
        const target = 'auspicious-names-by-birthday-2026';
        for (const slug of ['อาจารย์ณัฐ', 'ชื่อมงคลผู้ชาย-ผู้หญิง-ตามวันเกิด-2569']) {
            expect(ARTICLE_REDIRECT_MAP[slug]).toBe(target);
            expect(resolveArticle(slug, { ...dbOnly, slug })).toBeNull();
        }
        expect(isRedirectedArticleSlug(target)).toBe(false);
        expect(resolveArticle(target)?.content).toBeTruthy();
        const catalog = articleCatalog([dbOnly, dbOnly, { ...dbOnly, slug: 'อาจารย์ณัฐ' }]);
        const expected = new Set(articles.map(a => a.slug).filter(slug => !isRedirectedArticleSlug(slug)));
        expected.add(dbOnly.slug);
        expect(catalog).toHaveLength(expected.size);
        expect(new Set(catalog.map(a => a.slug))).toEqual(expected);
    });

    it('keeps hub and detail copy consistent even with stale database titles', () => {
        for (const slug of ['forbidden-letters-kalakini', 'thaksa-pakorn-naming-guide', 'boy-names-2569-50-auspicious']) {
            const row = { ...dbOnly, slug };
            const card = articleCatalog([row]).find(a => a.slug === slug);
            const detail = resolveArticle(slug, { ...row, content: '<p>บทความ</p>' });
            expect(card?.title).not.toBe(row.title);
            expect(detail?.title).toBe(card?.title);
            expect(detail?.excerpt).toBe(card?.excerpt);
            expect(detail?.metaTitle).toBe(card?.metaTitle);
        }
    });

    it('keeps the hub usable offline and connects every article shortcut to a complete local page', () => {
        const catalog = articleCatalog([]);
        const links = [...topicClusters.flatMap(group => group.links), ...articleFaqs];
        for (const { href } of links) {
            if (!href.startsWith('/articles/')) continue;
            const target = catalog.find(a => href === '/articles/' + a.slug);
            expect(target?.content, href).toBeTruthy();
        }
    });
});
