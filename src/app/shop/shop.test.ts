import React from 'react';
import { existsSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { shopCategories, shopProducts } from '@/data/shopProducts';
import { getHomePicks, nextPickStart, selectProducts } from '@/lib/shopCatalog';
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

it('moves two places in either direction and shows every product even in the first three slots', () => {
    const count = shopProducts.length;
    const cycle = [...shopProducts, ...shopProducts];
    const seen = new Set<string>();
    let start = 0;
    for (let index = 0; index < count; index += 2) {
        expect(start).toBe(index);
        const picks = getHomePicks(shopProducts, start);
        expect(picks).toEqual(cycle.slice(index, index + 9));
        for (const product of picks.slice(0, 3)) seen.add(product.id);
        const next = nextPickStart(start, 1, count);
        expect(nextPickStart(next, -1, count)).toBe(start);
        start = next;
    }
    expect(start).toBe(0);
    expect(seen).toEqual(new Set(shopProducts.map(p => p.id)));
});

it('wraps short lists without repeating products and handles an empty catalog', () => {
    const short = shopProducts.slice(0, 5);
    expect(nextPickStart(4, 1, short.length)).toBe(1);
    expect(nextPickStart(1, -1, short.length)).toBe(4);
    expect(getHomePicks(short, 4)).toEqual([short[4], ...short.slice(0, 4)]);
    expect(nextPickStart(0, 1, 0)).toBe(0);
    expect(nextPickStart(0, -1, 0)).toBe(0);
    expect(getHomePicks([], 0)).toEqual([]);
});

it('server-renders the first nine picks in curated order with controls, disclosure and catalog link', () => {
    const shelf = renderToStaticMarkup(React.createElement(ShopPreview));
    expectProductPhotos(shelf, 9);
    expect(shelf.match(/https:\/\/s\.shopee\.co\.th\/[A-Za-z0-9]+/g)).toEqual(shopProducts.slice(0, 9).map(p => p.affiliate));
    expect(shelf).toMatch(/<button\b[^>]*aria-label="เลื่อนสินค้าก่อนหน้า"/);
    expect(shelf).toMatch(/<button\b[^>]*aria-label="เลื่อนสินค้าถัดไป"/);
    expect(shelf).toMatch(/<button\b[^>]*aria-label="หยุดเลื่อนสินค้าอัตโนมัติ"/);
    expect(shelf).toContain('ค่าคอมมิชชัน');
    expect(shelf).toContain('href="/shop"');
});

it('limits related placements to one product with a disclosure and catalog link', () => {
    for (const topic of ['aura', 'finance', 'horses', 'colors'] as const) {
        const html = renderToStaticMarkup(React.createElement(RelatedProduct, { topic }));
        expect(html.match(/data-placement="related"/g)).toHaveLength(1);
        expectProductPhotos(html, 1);
        expect(html).toContain('ค่าคอมมิชชัน');
        expect(html).toContain('href="/shop"');
    }
});
