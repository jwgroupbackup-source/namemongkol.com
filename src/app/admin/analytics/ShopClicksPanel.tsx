'use client';

import { useEffect, useState } from 'react';
import { ChevronDown, ShoppingBag } from 'lucide-react';
import type { ShopClickReport } from '@/lib/shopClicks';

function PlacementList({ rows }: { rows: ShopClickReport['placements'] }) {
    return (
        <ul className="divide-y divide-slate-800 text-sm text-slate-300">
            {rows.map(({ label, clicks }) => (
                <li key={label} className="flex justify-between gap-3 py-2">
                    <span>{label}</span>
                    <span className="tabular-nums font-semibold text-emerald-300">{clicks.toLocaleString('th-TH')}</span>
                </li>
            ))}
        </ul>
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
    if (!report) return <p role="status" className="text-sm text-slate-300">กำลังโหลดข้อมูลคลิกสินค้า…</p>;
    if (!report.total) return <p className="text-sm text-slate-300">ยังไม่มีคลิกไปยังสินค้าในร้านช่วง {days} วันที่ผ่านมา</p>;

    return (
        <>
            <p className="text-sm text-slate-300">
                <strong className="mr-2 text-lg text-emerald-300">{report.total.toLocaleString('th-TH')} คลิก</strong>
                นับเฉพาะลิงก์สินค้าในร้านปัจจุบัน ตรวจสอบยอดขายและค่าคอมมิชชันได้ที่ Shopee Affiliate
            </p>
            <div className="mt-4 grid gap-6 lg:grid-cols-2">
                <div>
                    <h3 className="mb-2 font-semibold text-white">สินค้าที่มีคนคลิก</h3>
                    <div className="max-h-80 divide-y divide-slate-800 overflow-y-auto pr-2">
                        {report.products.map(item => (
                            <details key={item.id} className="text-sm">
                                <summary className="cursor-pointer py-2 text-slate-200 hover:text-white">
                                    <strong className="float-right ml-3 tabular-nums text-emerald-300">{item.clicks.toLocaleString('th-TH')}</strong>
                                    {item.title} <span className="text-xs text-slate-400">{item.detail}</span>
                                </summary>
                                <div className="pl-5"><PlacementList rows={item.placements} /></div>
                            </details>
                        ))}
                    </div>
                </div>
                <div>
                    <h3 className="mb-2 font-semibold text-white">จุดที่ผู้ใช้คลิกไปยัง Shopee</h3>
                    <PlacementList rows={report.placements} />
                </div>
            </div>
        </>
    );
}

export function ShopClicksPanel({ days, refresh }: { days: number; refresh: number }) {
    const [open, setOpen] = useState(false);
    return (
        <details className="group rounded-2xl border border-slate-700/50 bg-slate-900/50" onToggle={event => setOpen(event.currentTarget.open)}>
            <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-4 font-semibold text-white hover:text-emerald-200">
                <ShoppingBag className="shrink-0 text-emerald-400" size={20} aria-hidden />
                คลิกไปยัง Shopee ในช่วง {days} วันที่ผ่านมา
                <ChevronDown className="ml-auto shrink-0 group-open:rotate-180" size={18} aria-hidden />
            </summary>
            {open && <div className="px-5 pb-5"><ShopClicksBody key={`${days}-${refresh}`} days={days} /></div>}
        </details>
    );
}
