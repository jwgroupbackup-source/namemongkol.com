import { shopProducts } from '@/data/shopProducts';
import { shopGuideLinks } from '@/data/shopGuideLinks';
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

for (const [category, guide] of Object.entries(shopGuideLinks)) {
    placements.set(`guide_${category}`, `คู่มือ${guide.label}`);
}

type ClickRow = { button_key: string; session_id?: string | null; created_at?: string | null };
type ClickPage = { data: ClickRow[] | null; error: unknown; count?: number | null };
type Counter = { clicks: number; sessions: Set<string> };
type Counts = { clicks: number; sessions: number };

export function shopClickWindow(days: number, end = Date.now()) {
    const duration = days * 86_400_000;
    return { previousStart: end - 2 * duration, currentStart: end - duration, end };
}

function counter(): Counter {
    return { clicks: 0, sessions: new Set() };
}

function record(target: Counter, session: string | undefined) {
    target.clicks++;
    if (session) target.sessions.add(session);
}

function recordPlacement(sources: Map<string, Counter>, label: string, session: string | undefined) {
    const target = sources.get(label) ?? counter();
    record(target, session);
    sources.set(label, target);
}

function byPopularity(a: Counts, b: Counts) {
    return b.clicks - a.clicks || b.sessions - a.sessions;
}

function rankPlacements(sources: Map<string, Counter>) {
    return Array.from(sources, ([label, { clicks, sessions }]) => ({ label, clicks, sessions: sessions.size }))
        .sort(byPopularity);
}

// Session counts are not additive: one tab can click several placements and products.
export async function readShopClicks(
    fetchPage: (from: number, to: number) => PromiseLike<ClickPage>,
    period?: ReturnType<typeof shopClickWindow>,
) {
    const asOf = new Date(period?.end ?? Date.now()).toISOString();
    const products = new Map(shopProducts.map(({ id, title, detail, category }) => [
        id, {
            id, title, detail, category, current: counter(), previous: counter(),
            latest: null as number | null, sources: new Map<string, Counter>(),
        },
    ]));
    const current = counter();
    const previous = counter();
    const sources = new Map<string, Counter>();
    const pageSize = 500;
    let from = 0;
    let expected = Infinity;
    while (from < expected) {
        const { data, error, count } = await fetchPage(from, from + pageSize - 1);
        if (error || !data) throw new Error('โหลดข้อมูลคลิกสินค้าไม่สำเร็จ');
        if (from === 0 && count != null) expected = count;
        if (!data.length) {
            if (Number.isFinite(expected) && from < expected) throw new Error('ข้อมูลคลิกสินค้าไม่ครบ');
            break;
        }
        for (const { button_key, session_id, created_at } of data) {
            const match = /^funnel\.shop\.([a-z_]+)\.(\d+)\.outbound$/.exec(button_key);
            if (!match) continue;
            const source = placements.get(match[1]);
            const product = products.get(match[2]);
            if (!source || !product) continue;
            if (match[1].startsWith('guide_') && match[1] !== `guide_${product.category}`) continue;

            const timestamp = created_at ? Date.parse(created_at) : NaN;
            if (period && !(timestamp >= period.previousStart && timestamp < period.end)) continue;
            const id = session_id?.trim();
            const session = id?.toLowerCase() === 'unknown' ? undefined : id;
            if (period && timestamp < period.currentStart) {
                record(previous, session);
                record(product.previous, session);
                continue;
            }
            record(current, session);
            record(product.current, session);
            recordPlacement(product.sources, source, session);
            recordPlacement(sources, source, session);
            if (Number.isFinite(timestamp) && (product.latest === null || timestamp > product.latest)) {
                product.latest = timestamp;
            }
        }
        from += data.length;
        if (!Number.isFinite(expected) && data.length < pageSize) break;
    }
    return {
        total: current.clicks,
        sessions: current.sessions.size,
        previousTotal: previous.clicks,
        previousSessions: previous.sessions.size,
        asOf,
        placements: rankPlacements(sources),
        products: Array.from(products.values(), ({ id, title, detail, category, current, previous, latest, sources }) => ({
            id, title, detail, category,
            clicks: current.clicks,
            sessions: current.sessions.size,
            previousClicks: previous.clicks,
            previousSessions: previous.sessions.size,
            lastClickAt: latest === null ? null : new Date(latest).toISOString(),
            placements: rankPlacements(sources),
        })).sort(byPopularity),
    };
}

export type ShopClickReport = Awaited<ReturnType<typeof readShopClicks>>;
