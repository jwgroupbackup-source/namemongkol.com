import { expect, test, vi } from 'vitest';
import { meaningDiscoverySeeds } from '@/data/meaningDiscovery';
import { celebrityNameArticles, revisedCelebrityArticles } from '@/data/article-celebrity-names';
import { GET, generateStaticParams } from './[card]/route';

vi.mock('@/lib/socialImageResponse', () => ({
    socialImageResponse: (params: URLSearchParams) => Response.json(Object.fromEntries(params)),
}));

const requestCard = (card: string) => GET(new Request('https://example.test/api/og/ignored.png?title=untrusted'), {
    params: Promise.resolve({ card }),
});

test('all built-in, editorial and case study images are in the build-time allowlist', async () => {
    const cards = new Set(generateStaticParams().map(({ card }) => card));
    for (const slug of ['default', 'home', 'search', 'premium-search', 'meaning']) {
        expect(cards.has(`${slug}.png`)).toBe(true);
    }
    for (const name of meaningDiscoverySeeds) expect(cards.has(`meaning-${name}.png`)).toBe(true);
    for (const article of [...celebrityNameArticles, ...revisedCelebrityArticles]) {
        const card = `${article.slug}.png`;
        expect(cards.has(card)).toBe(true);
        expect(article.shareImage?.src).toContain(`/api/og/${card}`);
        expect(article.coverImage).toMatch(/^\/images\/articles\/.+\.webp$/);
        expect(await (await requestCard(card)).json()).toEqual(article.shareCard);
    }
});

test('ignores query overrides and does not generate new static images for unknown names', async () => {
    expect((await (await requestCard('search.png')).json()).title).toBe('ค้นหาชื่อมงคล');
    expect((await requestCard('meaning-ชื่อใหม่.png')).status).toBe(404);
});
