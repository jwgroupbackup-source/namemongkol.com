import { describe, expect, it } from 'vitest';
import { articles } from '@/data/articles';
import { isRedirectedArticleSlug } from './articleRedirects';
import { getRelatedArticles } from './relatedArticles';

const published = articles.filter(article => !isRedirectedArticleSlug(article.slug));
const mondayGirls = 'monday-girl-names-2569-no-sara';

describe('article discovery', () => {
    it('makes every canonical article reachable from the Monday names guide through related links', () => {
        const reached = new Set([mondayGirls]);
        for (const slug of reached) {
            const source = published.find(article => article.slug === slug)!;
            const targets = getRelatedArticles(source, articles).map(article => article.slug);
            expect(targets, slug).not.toContain(slug);
            expect(targets.length, slug).toBeLessThanOrEqual(3);
            expect(new Set(targets).size, slug).toBe(targets.length);
            for (const target of targets) {
                expect(isRedirectedArticleSlug(target), target).toBe(false);
                reached.add(target);
            }
        }
        expect(published.filter(article => !reached.has(article.slug)).map(article => article.slug)).toEqual([]);
    });

    it('links to the matching guide first even if the database returns a different order', () => {
        const source = published.find(article => article.slug === mondayGirls)!;
        const related = getRelatedArticles(source, [...published].reverse());
        expect(related[0].slug).toBe('monday-girl-names-2569-no-vowels-meaning');
        expect(related[1].slug).toBe('girl-names-2569-auspicious-modern');
    });

    it('preserves manual order, resolves old slugs, and skips unavailable or duplicate articles', () => {
        const guide = published.find(article => article.slug === 'auspicious-names-by-birthday-2026')!;
        const other = published.find(article => article.slug === 'what-is-name-analysis')!;
        const source = {
            ...guide,
            slug: mondayGirls,
            relatedSlugs: ['missing', mondayGirls, 'lucky-names-by-birthday-2569', guide.slug, other.slug],
        };
        const pool = [source, other, { ...guide, slug: 'lucky-names-by-birthday-2569' }, guide, guide];
        expect(getRelatedArticles(source, pool)).toEqual([guide, other]);
    });

    it('fills remaining slots by category and shared keywords without unrelated filler', () => {
        const source = { ...published[0], slug: 'new', category: 'names', keywords: ['Thai', 'baby'], relatedSlugs: [] };
        const category = { ...source, slug: 'same-category', keywords: [] };
        const keyword = { ...source, slug: 'keyword', category: 'other', keywords: ['thai'] };
        const both = { ...source, slug: 'both' };
        const unrelated = { ...keyword, slug: 'unrelated', keywords: [] };
        expect(getRelatedArticles(source, [unrelated, keyword, category, both])).toEqual([both, category, keyword]);
        expect(getRelatedArticles(source, [unrelated])).toEqual([]);
    });
});
