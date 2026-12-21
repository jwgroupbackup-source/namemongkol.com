import type { ShopClickReport } from '@/lib/shopClicks';
import { thaiActivityDate } from '@/lib/memberActivityDates';

export type RankedProduct = ShopClickReport['products'][number];
export type SortMetric = 'sessions' | 'clicks' | 'growth';

export function clickShare(clicks: number, total: number) {
    return total ? `${(clicks * 100 / total).toFixed(1)}%` : '–';
}

const time = new Intl.DateTimeFormat('th-TH', {
    day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit',
    timeZone: 'Asia/Bangkok', hourCycle: 'h23',
});

export function thaiTime(value: string | null) {
    return value ? time.format(new Date(value)) : '–';
}

function score(item: RankedProduct, metric: SortMetric) {
    return metric === 'growth' ? item.clicks - item.previousClicks : item[metric];
}

export function rankProducts(products: RankedProduct[], metric: SortMetric) {
    const sorted = [...products].sort((a, b) =>
        score(b, metric) - score(a, metric) || b.sessions - a.sessions || b.clicks - a.clicks,
    );
    let rank = 0;
    return sorted.map((item, index) => {
        const value = score(item, metric);
        if (!index || value !== score(sorted[index - 1], metric)) rank = index + 1;
        return { item, rank: value > 0 ? rank : null };
    });
}

export function shopReportFilename(asOf: string, days: number) {
    return `shop-clicks-${days}d-${thaiActivityDate(new Date(asOf))}.csv`;
}

export function shopReportCsv(report: ShopClickReport, days: number) {
    const rows = [
        ['ถึงเวลาไทย', 'ย้อนหลัง (วัน)', 'รหัสสินค้า', 'สินค้า', 'รุ่น', 'คลิกไป Shopee', 'เซสชันที่คลิก',
            'สัดส่วนคลิกทั้งเว็บ', 'คลิกช่วงก่อน', 'เซสชันช่วงก่อน', 'ผลต่างคลิก', 'คลิกล่าสุด (ไทย)', 'จุดที่คลิก (ครั้ง)'],
        ...report.products.map(item => [
            thaiTime(report.asOf), days, item.id, item.title, item.detail, item.clicks, item.sessions,
            clickShare(item.clicks, report.total), item.previousClicks, item.previousSessions, item.clicks - item.previousClicks,
            thaiTime(item.lastClickAt), item.placements.map(p => `${p.label} (${p.clicks})`).join(' / '),
        ]),
    ];
    return '\uFEFF' + rows.map(row => row.map(cell => `"${String(cell).replaceAll('"', '""')}"`).join(',')).join('\r\n');
}
