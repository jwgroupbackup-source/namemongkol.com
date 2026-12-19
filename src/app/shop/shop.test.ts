import React from 'react';
import { existsSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { shopCategories, shopProducts } from '@/data/shopProducts';
import { selectProducts } from '@/lib/shopCatalog';
import { RelatedProduct } from '@/components/shop/RelatedProduct';
import { ShopPreview } from '@/components/shop/ShopPreview';
import ShopPage from './page';

beforeAll(() => vi.stubGlobal('React', React));
afterAll(() => vi.unstubAllGlobals());

function expectProductPhotos(html: string, count: number) {
    const cards = html.match(/<a\b[^>]*data-placement="[^"]+"[^>]*>[\s\S]*?<\/a>/g) ?? [];
    expect(cards).toHaveLength(count);
    for (const card of cards) {
        const product = shopProducts.find(p => card.includes(`href="${p.affiliate}"`));
        expect(product).toBeDefined();
        expect(card).toContain(`src="/shop/${product?.id}.webp"`);
    }
}

it('publishes each curated product once with its local photo and a sponsored Shopee link', () => {
    expect(shopProducts).toHaveLength(20);
    expect(new Set(shopProducts.map(p => p.id)).size).toBe(20);
    expect(new Set(shopProducts.map(p => p.affiliate)).size).toBe(20);
    const html = renderToStaticMarkup(React.createElement(ShopPage));
    expectProductPhotos(html, 20);
    expect(html.match(/rel="sponsored nofollow noopener noreferrer"/g)).toHaveLength(20);
    expect(html).toContain('ค่าคอมมิชชัน');
    expect(html).not.toMatch(/affiliate\.shopee|Extra Comm|offer\/product_offer|shopee\.co\.th\/product\//);
    for (const p of shopProducts) {
        expect(p.affiliate).toMatch(/^https:\/\/s\.shopee\.co\.th\/[A-Za-z0-9]+$/);
        expect(p.price).toBeGreaterThan(0);
        expect(existsSync(`public/shop/${p.id}.webp`)).toBe(true);
        expect(html).toContain(`href="${p.affiliate}"`);
        expect(html).toContain(`funnel.shop.catalog.${p.id}.outbound`);
    }
});

it('filters by all eight categories, sorts by price and preserves editorial order on reset', () => {
    const original = shopProducts.map(p => p.id);
    const groups = Object.keys(shopCategories);
    expect(groups).toHaveLength(8);
    const selected = groups.flatMap(group => {
        const items = selectProducts(shopProducts, group, 'low');
        expect(items.length).toBeGreaterThan(0);
        expect(items.every((p, i) => p.category === group && (!i || p.price >= items[i - 1].price))).toBe(true);
        return items.map(p => p.id);
    });
    expect(selected.sort()).toEqual([...original].sort());
    expect(selectProducts(shopProducts, 'all', 'high')[0].price).toBe(1160);
    expect(selectProducts(shopProducts, 'all', 'low')[0].price).toBe(35);
    expect(selectProducts(shopProducts, 'all', 'curated').map(p => p.id)).toEqual(original);
});

it('limits promotion to three home links or one related item, with disclosure and a way to browse all', () => {
    const shelf = renderToStaticMarkup(React.createElement(ShopPreview));
    expect(shelf.match(/data-placement="home"/g)).toHaveLength(3);
    expectProductPhotos(shelf, 3);
    for (const p of shopProducts.slice(0, 3)) expect(shelf).toContain(p.affiliate);
    for (const topic of ['name', 'generator', 'phone', 'aura', 'finance', 'horses', 'colors'] as const) {
        const html = renderToStaticMarkup(React.createElement(RelatedProduct, { topic }));
        expect(html.match(/data-placement="related"/g)).toHaveLength(1);
        expectProductPhotos(html, 1);
        expect(html).toContain('ค่าคอมมิชชัน');
        expect(html).toContain('href="/shop"');
    }
});
