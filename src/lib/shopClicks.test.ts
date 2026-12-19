import { expect, it, vi } from 'vitest';
import { shopProducts } from '@/data/shopProducts';
import { readShopClicks } from './shopClicks';

const [first, second] = shopProducts;
const click = (placement: string, productId: string) => ({
    button_key: `funnel.shop.${placement}.${productId}.outbound`,
    session_id: 'private-session',
});

it('counts only known outbound links, grouped by item and placement with no raw event data', async () => {
    const data = [
        click('search', first.id), click('search', second.id), click('name_check', second.id),
        click('name_check', '999'), click('unknown', first.id),
        { button_key: 'funnel.shop.search.open' }, { button_key: 'funnel.premium.open' },
    ];
    const report = await readShopClicks(async () => ({ data, count: data.length, error: null }));
    expect(report.total).toBe(3);
    expect(report.placements).toEqual([
        { label: 'ค้นหาชื่อ', clicks: 2 }, { label: 'ตรวจชื่อและนามสกุล', clicks: 1 },
    ]);
    expect(report.products.map(item => [item.id, item.clicks])).toEqual([[second.id, 2], [first.id, 1]]);
    expect(report.products[0].placements).toHaveLength(2);
    expect(JSON.stringify(report)).not.toMatch(/private-session|button_key|affiliate|funnel\.shop/);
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
    expect(report.placements).toEqual([{ label: 'ผลวิเคราะห์เบอร์', clicks: rows.length }]);
});

it('distinguishes an empty period from incomplete data or a query error', async () => {
    await expect(readShopClicks(async () => ({ data: [], count: 0, error: null })))
        .resolves.toEqual({ total: 0, placements: [], products: [] });
    await expect(readShopClicks(async () => ({ data: [], count: 1, error: null }))).rejects.toThrow();
    await expect(readShopClicks(async () => ({ data: null, error: { message: 'failed' } }))).rejects.toThrow();
});
