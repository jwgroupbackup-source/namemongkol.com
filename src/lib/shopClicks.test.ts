import { expect, it, vi } from 'vitest';
import { shopProducts } from '@/data/shopProducts';
import { readShopClicks, shopClickWindow } from './shopClicks';

const [first, second, third] = shopProducts;
const click = (placement: string, productId: string, session: string | null = 'private-session') => ({
    button_key: `funnel.shop.${placement}.${productId}.outbound`,
    session_id: session,
});

it('counts only known outbound links, grouped by item and placement with no raw event data', async () => {
    const data = [
        click('search', first.id), click('search', second.id), click('name_check', second.id),
        click('name_check', '999'), click('unknown', first.id),
        click('guide_sim', first.id), { button_key: 'funnel.shop.guide_sim.tool' },
        { button_key: 'funnel.shop.search.open' }, { button_key: 'funnel.premium.open' },
    ];
    const report = await readShopClicks(async () => ({ data, count: data.length, error: null }));
    expect(report.total).toBe(3);
    expect(report.sessions).toBe(1);
    expect(report.placements).toEqual([
        { label: 'ค้นหาชื่อ', clicks: 2, sessions: 1 }, { label: 'ตรวจชื่อและนามสกุล', clicks: 1, sessions: 1 },
    ]);
    expect(report.products).toHaveLength(shopProducts.length);
    expect(report.products.slice(0, 2).map(item => [item.id, item.clicks, item.sessions]))
        .toEqual([[second.id, 2, 1], [first.id, 1, 1]]);
    expect(report.products[0].placements).toEqual([
        { label: 'ค้นหาชื่อ', clicks: 1, sessions: 1 },
        { label: 'ตรวจชื่อและนามสกุล', clicks: 1, sessions: 1 },
    ]);
    expect(JSON.stringify(report)).not.toMatch(/private-session|button_key|affiliate|funnel\.shop/);
});

it('uses adjacent half-open windows and only current clicks for sources and latest click', async () => {
    const period = shopClickWindow(7, Date.parse('2026-12-21T06:00:00.000Z'));
    const data = [
        { ...click('home', first.id), created_at: '2026-12-07T05:59:59.999Z' },
        { ...click('home', first.id), created_at: '2026-12-07T06:00:00.000Z' },
        { ...click('home', second.id), created_at: '2026-12-14T05:59:59.999Z' },
        { ...click('search', first.id), created_at: '2026-12-21T05:59:59.999Z' },
        { ...click('search', first.id), created_at: '2026-12-14T13:00:00+07:00' },
        { ...click('search', first.id, 'another-session'), created_at: '2026-12-14T06:00:00Z' },
        { ...click('home', first.id), created_at: '2026-12-21T06:00:00.000Z' },
        { ...click('home', first.id), created_at: 'invalid' },
        click('home', first.id),
    ];
    const report = await readShopClicks(async () => ({ data, count: data.length, error: null }), period);
    expect(report).toMatchObject({
        asOf: '2026-12-21T06:00:00.000Z', total: 3, sessions: 2, previousTotal: 2, previousSessions: 1,
        placements: [{ label: 'ค้นหาชื่อ', clicks: 3, sessions: 2 }],
    });
    expect(report.products[0]).toEqual({
        id: first.id, title: first.title, detail: first.detail, category: first.category,
        clicks: 3, sessions: 2, previousClicks: 1, previousSessions: 1,
        lastClickAt: '2026-12-21T05:59:59.999Z', placements: report.placements,
    });
    expect(report.products[1]).toMatchObject({
        id: second.id, clicks: 0, sessions: 0, previousClicks: 1, previousSessions: 1,
        lastClickAt: null, placements: [],
    });
});

it('orders ties by distinct sessions then catalog order and keeps clicks without usable session IDs', async () => {
    const data = [
        click('home', third.id, 'a'), click('home', third.id, 'b'),
        click('home', second.id, 'a'), click('home', second.id, 'b'),
        click('home', first.id, 'a'), click('home', first.id, ' a '),
        click('catalog', shopProducts[3].id, '   '), click('catalog', shopProducts[3].id, null),
        click('catalog', shopProducts[4].id, ' Unknown '),
        { button_key: `funnel.shop.catalog.${shopProducts[4].id}.outbound` },
    ];
    const report = await readShopClicks(async () => ({ data, error: null }));
    expect(report.total).toBe(10);
    expect(report.sessions).toBe(2);
    expect(report.products.slice(0, 5).map(item => [item.id, item.sessions]))
        .toEqual([[second.id, 2], [third.id, 2], [first.id, 1], [shopProducts[3].id, 0], [shopProducts[4].id, 0]]);
    expect(report.placements[1]).toEqual({ label: 'หน้ารวมสินค้า', clicks: 4, sessions: 0 });
});

it('continues from actual page lengths when the backend caps a page below the requested size', async () => {
    const rows = Array.from({ length: 1003 }, () => click('phone_result', first.id));
    const fetchPage = vi.fn(async (from: number, to: number) => ({
        data: rows.slice(from, Math.min(from + 400, to + 1)),
        count: from === 0 ? rows.length : null,
        error: null,
    }));
    const report = await readShopClicks(fetchPage);
    expect(report.total).toBe(rows.length);
    expect(fetchPage.mock.calls).toEqual([[0, 499], [400, 899], [800, 1299]]);
    expect(report.sessions).toBe(1);
    expect(report.placements).toEqual([{ label: 'ผลวิเคราะห์เบอร์', clicks: rows.length, sessions: 1 }]);
});

it('distinguishes an empty period from incomplete data or a query error', async () => {
    const report = await readShopClicks(async () => ({ data: [], count: 0, error: null }));
    expect(report).toMatchObject({ total: 0, sessions: 0, previousTotal: 0, previousSessions: 0, placements: [] });
    expect(report.products.map(item => item.id)).toEqual(shopProducts.map(item => item.id));
    for (const item of report.products) {
        expect(item).toMatchObject({
            clicks: 0, sessions: 0, previousClicks: 0, previousSessions: 0, lastClickAt: null, placements: [],
        });
    }
    await expect(readShopClicks(async () => ({ data: [], count: 1, error: null }))).rejects.toThrow();
    await expect(readShopClicks(async () => ({ data: null, error: { message: 'failed' } }))).rejects.toThrow();
});
