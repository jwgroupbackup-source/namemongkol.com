import { shopProducts } from '@/data/shopProducts';
import type { RecommendationPlacement } from './shopRecommendations';

const placements = new Map(Object.entries({
    home: 'หน้าแรก',
    catalog: 'หน้ารวมสินค้า',
    related: 'สินค้าเกี่ยวข้อง',
    search: 'ค้นหาชื่อ',
    premium_search: 'ค้นหาชื่อพรีเมียม',
    name_check: 'ตรวจชื่อและนามสกุล',
    home_result: 'ผลวิเคราะห์ชื่อจากหน้าแรก',
    generator: 'สร้างชื่อ',
    name_analysis: 'วิเคราะห์หลายชื่อ',
    premium_analysis: 'วิเคราะห์ชื่อพรีเมียม',
    comparison: 'เปรียบเทียบชื่อ',
    birthday: 'ชื่อตามวันเกิด',
    name_article: 'บทความเรื่องชื่อ',
    phone_form: 'แบบฟอร์มวิเคราะห์เบอร์',
    phone_result: 'ผลวิเคราะห์เบอร์',
    phone_article: 'บทความเรื่องเบอร์',
} satisfies Record<RecommendationPlacement | 'home' | 'catalog' | 'related', string>));

type ClickPage = { data: { button_key: string }[] | null; error: unknown; count?: number | null };

function rankPlacements(counts: Map<string, number>) {
    return Array.from(counts, ([label, clicks]) => ({ label, clicks })).sort((a, b) => b.clicks - a.clicks);
}

// Keep only counters for published products and known placements, even for long reporting periods.
export async function readShopClicks(fetchPage: (from: number, to: number) => PromiseLike<ClickPage>) {
    const products = new Map(shopProducts.map(({ id, title, detail }) => [
        id, { id, title, detail, clicks: 0, sources: new Map<string, number>() },
    ]));
    const sources = new Map<string, number>();
    const pageSize = 500;
    let total = 0;
    let from = 0;
    let expected = Infinity;
    while (from < expected) {
        const { data, error, count } = await fetchPage(from, from + pageSize - 1);
        if (error || !data) throw new Error('โหลดข้อมูลคลิกสินค้าไม่สำเร็จ');
        if (count != null) expected = count;
        if (!data.length) {
            if (Number.isFinite(expected) && from < expected) throw new Error('ข้อมูลคลิกสินค้าไม่ครบ');
            break;
        }
        for (const { button_key } of data) {
            const match = /^funnel\.shop\.([a-z_]+)\.(\d+)\.outbound$/.exec(button_key);
            if (!match) continue;
            const source = placements.get(match[1]);
            const product = products.get(match[2]);
            if (!source || !product) continue;
            total++;
            product.clicks++;
            product.sources.set(source, (product.sources.get(source) ?? 0) + 1);
            sources.set(source, (sources.get(source) ?? 0) + 1);
        }
        from += data.length;
        if (!Number.isFinite(expected) && data.length < pageSize) break;
    }
    return {
        total,
        placements: rankPlacements(sources),
        products: Array.from(products.values())
            .filter(product => product.clicks > 0)
            .sort((a, b) => b.clicks - a.clicks)
            .map(({ sources, ...product }) => ({ ...product, placements: rankPlacements(sources) })),
    };
}

export type ShopClickReport = Awaited<ReturnType<typeof readShopClicks>>;
