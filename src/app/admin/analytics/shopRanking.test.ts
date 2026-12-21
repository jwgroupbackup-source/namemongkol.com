import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { shopProducts } from '@/data/shopProducts';
import { readShopClicks, shopClickWindow } from '@/lib/shopClicks';
import { ShopRanking } from './ShopClicksPanel';
import { clickShare, rankProducts, shopReportCsv, shopReportFilename, thaiTime } from './shopRanking';

beforeAll(() => vi.stubGlobal('React', React));
afterAll(() => vi.unstubAllGlobals());

const period = shopClickWindow(7, Date.parse('2026-12-21T14:00:00+07:00'));
const [a, b, c, d] = shopProducts;
const click = (id: string, session: string, previous = false) => ({
    button_key: `funnel.shop.catalog.${id}.outbound`,
    session_id: session,
    created_at: new Date(period.currentStart + (previous ? -1000 : 1000)).toISOString(),
});
const data = [
    click(a.id, 'one-tab'), click(a.id, 'one-tab'), click(a.id, 'one-tab'),
    click(b.id, 'one-tab'), click(b.id, 'other-tab'),
    click(c.id, 'one-tab'), click(c.id, 'other-tab'),
    click(a.id, 'one-tab', true), click(a.id, 'other-tab', true), click(d.id, 'other-tab', true),
];

it('ranks independent sessions separately from repeat clicks, shares ranks and leaves zeros unranked', async () => {
    const report = await readShopClicks(async () => ({ data, error: null }), period);
    const byInterest = rankProducts(report.products, 'sessions');
    expect(byInterest.slice(0, 4).map(r => r.rank)).toEqual([1, 1, 3, null]);
    expect(byInterest[0].item.id).toBe(b.id);
    expect(rankProducts(report.products, 'clicks')[0].item.id).toBe(a.id);
    const byGrowth = rankProducts(report.products, 'growth');
    expect(byGrowth[0].item.id).toBe(b.id);
    expect(byGrowth.at(-1)?.item.id).toBe(d.id);
    expect(clickShare(3, 7)).toBe('42.9%');
    expect(clickShare(0, 0)).toBe('–');
    expect(report.products[0].id).toBe(a.id);
});

it('dates the CSV filename by the same Bangkok day as the report, even at midnight', () => {
    expect(shopReportFilename('2026-12-31T16:59:59Z', 7)).toBe('shop-clicks-7d-2026-12-31.csv');
    expect(shopReportFilename('2026-12-31T17:00:00Z', 30)).toBe('shop-clicks-30d-2027-01-01.csv');
});

it('exports one Thai CSV row per catalog product and no tracking identifiers or Shopee URLs', async () => {
    const report = await readShopClicks(async () => ({ data, error: null }), period);
    const csv = shopReportCsv(report, 7);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv.split('\r\n')).toHaveLength(shopProducts.length + 1);
    expect(csv).toContain('หน้ารวมสินค้า (3)');
    expect(csv).toContain('42.9%');
    expect(csv).not.toMatch(/shopee\.co|one-tab|other-tab|funnel\.shop/);
    expect(thaiTime(report.asOf)).toContain('14:00');
});

it('renders actual products and their source breakdown with no outbound links on the admin page', async () => {
    const report = await readShopClicks(async () => ({ data, error: null }), period);
    const html = renderToStaticMarkup(React.createElement(ShopRanking, { report, days: 7 }));
    expect(html).toContain('แสดง 5 จาก 20 ชิ้น');
    expect(html).toContain('ยังไม่มีคลิก (17)');
    expect(html).toContain('หน้ารวมสินค้า');
    expect(html).toContain(`/shop/${b.id}.webp`);
    expect(html.indexOf(b.title)).toBeLessThan(html.indexOf(a.title));
    expect(html).not.toMatch(/shopee\.co|funnel\.shop|one-tab|other-tab/);
});

it('handles an empty period without misleading percentages', async () => {
    const report = await readShopClicks(async () => ({ data: [], error: null }), period);
    const html = renderToStaticMarkup(React.createElement(ShopRanking, { report, days: 7 }));
    expect(html).toContain('ยังไม่มีคลิกไป Shopee');
    expect(html).not.toMatch(/NaN|Infinity|0\.0%/);
});
