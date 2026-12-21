import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { shopGuides } from '@/data/shopGuides';
import { shopGuideLinks } from '@/data/shopGuideLinks';
import { shopProducts } from '@/data/shopProducts';
import { canonicalUrl } from '@/lib/seo';
import { readShopClicks } from '@/lib/shopClicks';
import { ShopRecommendations } from '@/components/shop/ShopRecommendations';
import { RelatedProduct } from '@/components/shop/RelatedProduct';
import ShopPage from './page';
import ShopGuidePage, { generateMetadata, generateStaticParams } from './[slug]/page';

beforeAll(() => vi.stubGlobal('React', React));
afterAll(() => vi.unstubAllGlobals());

it('publishes eight discoverable static guides covering the whole catalog once', () => {
    const html = renderToStaticMarkup(React.createElement(ShopPage));
    const slugs = Object.values(shopGuideLinks).map(guide => guide.slug);
    expect(new Set(slugs).size).toBe(8);
    expect(generateStaticParams()).toEqual(slugs.map(slug => ({ slug })));
    for (const slug of slugs) expect(html).toContain(`href="/shop/${slug}"`);
    const ids = shopGuides.flatMap(guide => guide.comparisons.map(row => row.product.id));
    expect(ids.sort()).toEqual(shopProducts.map(product => product.id).sort());
    expect(new Set(shopGuides.map(g => g.title)).size).toBe(8);
    expect(new Set(shopGuides.map(g => g.description)).size).toBe(8);
});

it.each(shopGuides)('renders /shop/$slug with original advice, metadata and tracked catalog items', async guide => {
    const props = { params: Promise.resolve({ slug: guide.slug }) };
    const meta = await generateMetadata(props);
    const url = canonicalUrl(`/shop/${guide.slug}`);
    expect(meta.alternates?.canonical).toBe(url);
    expect(meta.openGraph).toMatchObject({ url, title: guide.title, description: guide.description });
    const html = renderToStaticMarkup(await ShopGuidePage(props));
    expect(html.match(/<h1>/g)).toHaveLength(1);
    expect(html).toContain(`<h1>${guide.title}</h1>`);
    expect(html).toContain(`href="${guide.tool.href}"`);
    expect(html).toContain('href="/shop"');
    const related = [...html.matchAll(/href="\/shop\/([a-z-]+)"/g)].map(match => match[1]);
    expect(new Set(related).size).toBe(2);
    expect(related).not.toContain(guide.slug);
    for (const slug of related) expect(shopGuides.some(item => item.slug === slug)).toBe(true);
    expect(html).toContain('ค่าคอมมิชชัน');
    expect(html.match(/<details>/g)).toHaveLength(guide.questions.length);
    expect(guide.questions.length).toBeGreaterThanOrEqual(2);
    expect(guide.sections.some(section => section.rows?.length)).toBe(true);
    for (const { heading } of guide.sections) expect(html).toContain(heading);
    const json = html.match(/<script type="application\/ld\+json">(.+?)<\/script>/)?.[1];
    const [article, crumbs] = JSON.parse(json!)['@graph'];
    expect(article).toMatchObject({ '@type': 'Article', mainEntityOfPage: url, headline: guide.title });
    expect(crumbs.itemListElement[2].item).toBe(url);
    expect(html.match(/rel="sponsored nofollow noopener noreferrer"/g)).toHaveLength(guide.comparisons.length);
    const clicks = guide.comparisons.map(({ product, bestFor, check }) => {
        expect(html).toContain(`href="${product.affiliate}"`);
        expect(html).toContain(`src="/shop/${product.id}.webp"`);
        expect(html).toContain(bestFor);
        expect(html).toContain(check);
        const key = `funnel.shop.guide_${product.category}.${product.id}.outbound`;
        expect(html).toContain(`data-track="${key}"`);
        return { button_key: key };
    });
    const report = await readShopClicks(async () => ({ data: clicks, count: clicks.length, error: null }));
    expect(report.placements).toEqual([{ label: `คู่มือ${guide.label}`, clicks: clicks.length, sessions: 0 }]);
});

it('links recommendations to relevant guides while keeping catalog access', () => {
    const phone = renderToStaticMarkup(React.createElement(ShopRecommendations, { placement: 'phone_form' }));
    const birthday = renderToStaticMarkup(React.createElement(ShopRecommendations, { placement: 'birthday', day: 'monday' }));
    const finance = renderToStaticMarkup(React.createElement(RelatedProduct, { topic: 'finance' }));
    expect(phone).toContain('href="/shop/lucky-sim"');
    expect(birthday).toContain('href="/shop/birthstone-bracelets"');
    expect(finance).toContain('href="/shop/lucky-rings"');
});

it('rejects unknown guides instead of serving a duplicate category page', async () => {
    const props = { params: Promise.resolve({ slug: 'unknown' }) };
    await expect(ShopGuidePage(props)).rejects.toThrow('404');
    await expect(generateMetadata(props)).rejects.toThrow('404');
});
