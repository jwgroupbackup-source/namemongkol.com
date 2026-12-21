'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { ChevronDown, Download, ShoppingBag } from 'lucide-react';
import { shopGuideLinks } from '@/data/shopGuideLinks';
import type { ShopClickReport } from '@/lib/shopClicks';
import { clickShare, rankProducts, shopReportCsv, shopReportFilename, thaiTime, type RankedProduct, type SortMetric } from './shopRanking';
import styles from './shopClicks.module.css';

const number = new Intl.NumberFormat('th-TH');
const firstPage = 5;

function download(report: ShopClickReport, days: number) {
    const url = URL.createObjectURL(new Blob([shopReportCsv(report, days)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = shopReportFilename(report.asOf, days);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

function Change({ current, previous }: { current: number; previous: number }) {
    const delta = current - previous;
    return (
        <span className={delta > 0 ? styles.up : delta < 0 ? styles.down : styles.muted}>
            {delta > 0 ? '+' : ''}{number.format(delta)}
        </span>
    );
}

function Placements({ rows }: { rows: ShopClickReport['placements'] }) {
    return (
        <ul className={styles.placements}>
            {rows.map(({ label, clicks, sessions }) => (
                <li key={label}>
                    <span>{label}</span>
                    <span>{number.format(clicks)} คลิก · {number.format(sessions)} เซสชัน</span>
                </li>
            ))}
        </ul>
    );
}

function ProductRow({ item, total, rank }: { item: RankedProduct; total: number; rank: number | null }) {
    const share = clickShare(item.clicks, total);
    return (
        <details className={styles.row}>
            <summary className={styles.columns}>
                <span className={styles.rank}>{rank ?? '–'}</span>
                <span className={styles.identity}>
                    <Image src={`/shop/${item.id}.webp`} alt="" width={52} height={52} unoptimized />
                    <span><strong>{item.title}</strong><small>{item.detail}</small></span>
                </span>
                <span className={styles.value}><small>เซสชัน</small>{number.format(item.sessions)}</span>
                <span className={styles.value}><small>คลิก</small>{number.format(item.clicks)}</span>
                <span className={styles.value}>
                    <small>ส่วนแบ่ง</small>{share}
                    {total > 0 && <span className={styles.bar} aria-hidden="true"><span style={{ width: share }} /></span>}
                </span>
                <span className={styles.value}><small>ผลต่างคลิก</small><Change current={item.clicks} previous={item.previousClicks} /></span>
                <ChevronDown size={17} aria-hidden="true" />
            </summary>
            <div className={styles.detail}>
                <p>ช่วงก่อน {number.format(item.previousClicks)} คลิก จาก {number.format(item.previousSessions)} เซสชัน</p>
                {item.lastClickAt && <p>คลิกล่าสุด {thaiTime(item.lastClickAt)} น.</p>}
                {item.clicks ? (
                    <><strong>จุดที่คลิกสินค้านี้</strong><Placements rows={item.placements} /></>
                ) : <p>ยังไม่มีคลิกสินค้านี้ในช่วงที่เลือก</p>}
            </div>
        </details>
    );
}

export function ShopRanking({ report, days }: { report: ShopClickReport; days: number }) {
    const [sort, setSort] = useState<SortMetric>('sessions');
    const [filter, setFilter] = useState('all');
    const [expanded, setExpanded] = useState(false);
    const active = report.products.filter(item => item.clicks > 0).length;
    const filtered = report.products.filter(item => {
        if (filter === 'zero') return !item.clicks;
        return filter === 'all' || filter === item.category;
    });
    const ranked = rankProducts(filtered, sort);
    const rows = expanded ? ranked : ranked.slice(0, firstPage);

    return (
        <>
            <div className={styles.overview}>
                <div>
                    <p className={styles.totals}>
                        <span><b>{number.format(report.total)}</b> คลิกไป Shopee</span>
                        <span><b>{number.format(report.sessions)}</b> เซสชันที่คลิก</span>
                        <span>มีคลิก <b>{active}/{report.products.length}</b> ชิ้น</span>
                    </p>
                    <p className={styles.muted}>
                        {days} วันก่อนหน้า มี {number.format(report.previousTotal)} คลิก จาก {number.format(report.previousSessions)} เซสชัน
                        {' · '}ผลต่าง <Change current={report.total} previous={report.previousTotal} /> คลิก
                    </p>
                </div>
                <button type="button" onClick={() => download(report, days)}>
                    <Download size={16} aria-hidden="true" /> CSV ทุกสินค้า
                </button>
            </div>

            <div className={styles.controls}>
                <label>เรียงตาม
                    <select value={sort} onChange={event => setSort(event.target.value as SortMetric)}>
                        <option value="sessions">เซสชันที่คลิกมากสุด</option>
                        <option value="clicks">จำนวนคลิกมากสุด</option>
                        <option value="growth">คลิกเพิ่มขึ้นมากสุด</option>
                    </select>
                </label>
                <label>แสดง
                    <select value={filter} onChange={event => { setFilter(event.target.value); setExpanded(false); }}>
                        <option value="all">สินค้าทั้งหมด ({report.products.length})</option>
                        <option value="zero">ยังไม่มีคลิก ({report.products.length - active})</option>
                        <optgroup label="เลือกหมวดสินค้า">
                            {Object.entries(shopGuideLinks).map(([key, guide]) =>
                                <option key={key} value={key}>{guide.label}</option>)}
                        </optgroup>
                    </select>
                </label>
            </div>
            <p className={styles.hint} role="status">
                {report.total === 0 ? 'ยังไม่มีคลิกไป Shopee ในช่วงที่เลือก ลองเปลี่ยนช่วงวันที่ด้านบน'
                    : ranked.length === 0 ? 'สินค้าทุกชิ้นมีคลิกแล้ว'
                    : `แสดง ${rows.length} จาก ${ranked.length} ชิ้น · แตะสินค้าเพื่อดูจุดที่คลิกและเวลาล่าสุด`}
            </p>
            {rows.length > 0 && (
                <>
                    <div className={`${styles.columns} ${styles.labels}`} aria-hidden="true">
                        <span>#</span><span>สินค้า</span><span>เซสชันที่คลิก</span><span>คลิก</span><span>สัดส่วนคลิก</span><span>ผลต่างคลิก</span>
                    </div>
                    {rows.map(({ item, rank }) => <ProductRow key={item.id} item={item} total={report.total} rank={rank} />)}
                    {ranked.length > firstPage && (
                        <button className={styles.more} type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                            {expanded ? 'ย่อรายการ' : `ดูครบ ${ranked.length} ชิ้น`} <ChevronDown size={16} aria-hidden="true" />
                        </button>
                    )}
                </>
            )}
            {report.placements.length > 0 && (
                <details className={styles.sources}>
                    <summary>ดูยอดคลิกทุกสินค้าตามจุดที่แสดง <ChevronDown size={17} aria-hidden="true" /></summary>
                    <Placements rows={report.placements} />
                </details>
            )}
            <footer>
                <p>คลิกซ้ำสินค้าเดิมในเซสชันเดียวกันนับเป็น 1 เซสชัน คนเดียวอาจมีหลายเซสชัน สัดส่วนคิดจากคลิกสินค้าทั้งเว็บในช่วงที่เลือก</p>
                <p>ข้อมูลถึง {thaiTime(report.asOf)} น. เวลาไทย · ตรวจยอดสั่งซื้อและค่าคอมมิชชันที่ Shopee Affiliate</p>
            </footer>
        </>
    );
}

function ShopClicksBody({ days }: { days: number }) {
    const [report, setReport] = useState<ShopClickReport | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        async function load() {
            try {
                const res = await fetch(`/api/admin/analytics?type=shop-clicks&days=${days}`, { signal, cache: 'no-store' });
                if (!res.ok) throw new Error();
                const result = await res.json();
                if (!result.success || !result.data) throw new Error();
                if (!signal.aborted) setReport(result.data);
            } catch {
                if (!signal.aborted) setFailed(true);
            }
        }
        void load();
        return () => controller.abort();
    }, [days]);

    if (failed) return <p role="alert" className="text-sm text-rose-300">โหลดรายงานไม่ได้ กรุณากดรีเฟรชที่ด้านบนเพื่อลองอีกครั้ง</p>;
    if (!report) return <p role="status" className={styles.hint}>กำลังโหลดอันดับสินค้า…</p>;
    return <ShopRanking report={report} days={days} />;
}

export function ShopClicksPanel({ days, refresh }: { days: number; refresh: number }) {
    return (
        <section className={styles.panel} aria-labelledby="product-ranking-title">
            <h2 id="product-ranking-title">
                <ShoppingBag size={21} aria-hidden="true" />
                สินค้าสายมูที่คนสนใจ · {days} วันล่าสุด
            </h2>
            <ShopClicksBody key={`${days}-${refresh}`} days={days} />
        </section>
    );
}
