import { describe, expect, it } from 'vitest';
import { articles } from '@/data/articles';
import { applyArticleSearchPresentation } from './articleSearchPresentation';

function sourceFor(slug: string) {
    const article = articles.find(entry => entry.slug === slug);
    if (!article) throw new Error(`No source article for ${slug}`);
    return article;
}

describe('article search presentation', () => {
    it.each([
        ['lucky-numbers-2569-guide', ['24, 42', '56', '65', 'วันจันทร์']],
        ['naming-style-evolution-5-generations', ['สมชาย', 'พรพรรณ', 'เอวา', 'สกาย']],
        ['boy-names-2569-50-auspicious', ['ธนเดช', 'ธนกร']],
        ['girl-names-2569-50-auspicious', ['มิรา', 'ลิตา']],
        ['history-of-thai-naming-tradition', ['ทักษาปกรณ์', 'รัชกาลที่ 6', 'เลขศาสตร์']],
    ] as const)('uses examples from %s on both the card and the detail page', (slug, examples) => {
        const source = sourceFor(slug);
        const detail = applyArticleSearchPresentation(source);
        const card = applyArticleSearchPresentation({
            slug, title: 'Old title', excerpt: 'Old lead', metaTitle: 'Old SEO title', metaDescription: 'Old snippet',
        });
        expect(detail).toMatchObject(card);
        expect(card.title).not.toBe('Old title');
        expect(card.metaTitle).not.toContain('NameMongkol');
        expect(card.metaDescription).not.toBe('Old snippet');
        expect(detail.content).toBe(source.content);
        expect(detail.toc).toBe(source.toc);
        expect(detail.relatedSlugs).toBe(source.relatedSlugs);
        expect(applyArticleSearchPresentation(detail)).toEqual(detail);
        for (const example of examples) {
            expect(card.excerpt).toContain(example);
            expect(source.content).toContain(example);
        }
    });

    it.each([
        ['supajee-suthampun-numerology-a-plus', 'ศุภจี สุธรรมพันธุ์'],
        ['case-study-khemanit-name-analysis', 'เขมนิจ จามิกรณ์'],
    ])('preserves the calculated results and editorial notes for %s', (slug, fullName) => {
        const source = sourceFor(slug);
        const detail = applyArticleSearchPresentation(Object.freeze({ ...source }));
        expect(detail.title).toContain(fullName);
        expect(detail.metaTitle).toContain(fullName);
        expect(detail.title + detail.metaTitle).not.toMatch(/A\+|ร่ำรวย|รวยและดัง|CEO/);
        expect(detail).toEqual({ ...source, title: detail.title, metaTitle: detail.metaTitle });
    });

    it('leaves unrelated and unknown slugs untouched', () => {
        for (const slug of ['monday-girl-names-2569-no-sara', '__proto__', 'toString']) {
            const article = { slug, title: 'ต้นฉบับ', excerpt: 'บทนำ' };
            expect(applyArticleSearchPresentation(article)).toBe(article);
        }
    });
});
