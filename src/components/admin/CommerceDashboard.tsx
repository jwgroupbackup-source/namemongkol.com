'use client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { CommerceMetrics } from '@/lib/adminCommerce';

type Report = CommerceMetrics & { dates: { from: string; to: string } };
const money = (value: number) => value.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const segmentNames: Record<string, string> = { baby: 'ตั้งชื่อลูก', rename: 'เปลี่ยนชื่อ', unknown: 'ไม่ระบุกลุ่ม' };

export function CommerceDashboard() {
    const [report, setReport] = useState<Report | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
    const [from, setFrom] = useState(''), [to, setTo] = useState('');
    const load = useCallback(async (query = '') => {
        setBusy(true); setError('');
        try {
            const response = await fetch(`/api/admin/commerce${query}`, { cache: 'no-store' });
            const payload = await response.json();
            if (!response.ok || !payload.success) throw new Error(payload.error ?? 'โหลดสถิติไม่สำเร็จ');
            setReport(payload); setFrom(payload.dates.from); setTo(payload.dates.to);
        } catch (reason) { setError(reason instanceof Error ? reason.message : 'โหลดสถิติไม่สำเร็จ'); }
        finally { setBusy(false); }
    }, []);
    useEffect(() => { void load(); }, [load]);
    const reload = () => load(`?${new URLSearchParams({ from, to })}`);
    return <section className="space-y-6 border-t border-slate-700 pt-8" aria-labelledby="commerce-heading">
        <header className="flex flex-wrap items-end justify-between gap-4"><div><h2 id="commerce-heading" className="text-2xl font-bold text-slate-100">ยอดขายและเส้นทางเติมเครดิต</h2><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-300">แยกแอดมิน บัญชีทดสอบ และรายการทดสอบออก ยืนยันผู้จ่ายจากรายการฝั่งเซิร์ฟเวอร์ เวลาไทย</p></div><form onSubmit={event => { event.preventDefault(); void reload(); }} className="flex flex-wrap items-end gap-3"><label className="text-sm text-slate-300">ตั้งแต่<input aria-label="วันที่เริ่มรายงาน" type="date" required value={from} onChange={event => setFrom(event.target.value)} className="mt-2 block min-h-11 rounded-lg border border-slate-600 bg-slate-900 px-3 text-slate-100" /></label><label className="text-sm text-slate-300">ถึง<input aria-label="วันที่สิ้นสุดรายงาน" type="date" required value={to} onChange={event => setTo(event.target.value)} className="mt-2 block min-h-11 rounded-lg border border-slate-600 bg-slate-900 px-3 text-slate-100" /></label><button disabled={busy} className="min-h-11 rounded-lg bg-amber-300 px-4 font-bold text-slate-900 disabled:opacity-50">{busy ? 'กำลังโหลด…' : 'ดูรายงาน'}</button></form></header>
        {error && <p role="alert" className="rounded-xl border border-red-400/30 bg-red-950/30 p-4 text-red-200">{error}</p>}
        {report && <>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-5 rounded-2xl border border-slate-700 bg-slate-900/50 p-6 lg:grid-cols-4">{[
                ['สมัครใหม่', `${report.summary.signups} บัญชี`], ['ผู้เติมครั้งแรก', `${report.summary.firstBuyers} บัญชี`],
                ['ผู้ซื้อแพ็ก 249/599', `${report.summary.premiumBuyers} บัญชี`], ['ยอดเติมก่อนหักต้นทุน', `${money(report.summary.grossRevenue)} บาท`],
                ['ยอดคืนเงินที่บันทึก', `${money(report.summary.refunds)} บาท`], ['รายได้หลังหักต้นทุน', report.summary.netRevenue === null ? 'รอบันทึกต้นทุน' : `${money(report.summary.netRevenue)} บาท`],
                ['รายการที่ต้นทุนยังไม่ครบ', `${report.summary.missingCosts} รายการ`], ['เติมภายใน 7 วันหลังสมัคร', `${report.summary.paidWithin7Days}/${report.summary.maturedSignups} บัญชี`],
            ].map(([label, value]) => <div key={label}><dt className="text-sm leading-6 text-slate-300">{label}</dt><dd className="mt-2 text-xl font-bold text-slate-100">{value}</dd></div>)}</dl>
            <p className="text-sm leading-6 text-slate-400">ตัวหารของการเติมภายใน 7 วันนับเฉพาะสมาชิกที่สมัครในช่วงรายงานและมีเวลาสังเกตครบ 7 วันแล้ว จำนวนเซสชันอาจมาจากคนเดิมหลายครั้ง</p>
            <div className="overflow-x-auto"><table className="w-full min-w-[740px] text-left text-sm"><caption className="mb-4 text-left text-base font-semibold text-slate-100">ผลแยกตามกลุ่มลูกค้า</caption><thead className="border-b border-slate-600 text-slate-300"><tr>{['กลุ่ม', 'เห็นข้อเสนอ / เซสชัน', 'ดูตัวอย่าง / เซสชัน', 'เริ่มจ่าย / เซสชัน', 'ผู้เติม / บัญชี', 'ชุดที่เปิดสำเร็จ', 'ยอดเติม / บาท'].map(label => <th key={label} scope="col" className="px-3 py-3 font-medium">{label}</th>)}</tr></thead><tbody className="text-slate-100">{report.segments.map(row => <tr key={row.segment} className="border-b border-slate-800"><th scope="row" className="px-3 py-4 font-medium">{segmentNames[row.segment] ?? row.segment}</th>{[row.offerSessions, row.previewSessions, row.checkoutSessions, row.buyers, row.unlockedSets, money(row.grossRevenue)].map((value, index) => <td key={index} className="px-3 py-4 tabular-nums">{value}</td>)}</tr>)}</tbody></table></div>
            <div className="overflow-x-auto"><table className="w-full min-w-[380px] text-left text-sm"><caption className="mb-3 text-left text-base font-semibold text-slate-100">แหล่งที่มาของผู้เติมเงินจริง</caption><thead className="border-b border-slate-600 text-slate-300"><tr><th className="p-3">แหล่งที่มาในเซสชันเริ่มต้น</th><th className="p-3">ผู้เติม / บัญชี</th><th className="p-3">ยอดเติม / บาท</th></tr></thead><tbody>{report.sources.length ? report.sources.map(row => <tr key={row.source} className="border-b border-slate-800 text-slate-100"><td className="p-3">{row.source}</td><td className="p-3">{row.buyers}</td><td className="p-3">{money(row.revenue)}</td></tr>) : <tr><td colSpan={3} className="p-5 text-slate-400">ยังไม่มีรายการเติมจากลูกค้าทั่วไปในช่วงนี้</td></tr>}</tbody></table></div>
            {report.payments.length > 0 && <details className="border-t border-slate-700 pt-5"><summary className="min-h-11 cursor-pointer py-3 text-base font-semibold text-slate-100">บันทึกต้นทุนจริงต่อรายการ (30 รายการล่าสุด)</summary><p className="mb-4 text-sm leading-6 text-slate-300">ใส่ค่ารับชำระและต้นทุนบริการเป็นบาทตามจริง ค่า 0 หมายถึงยืนยันแล้วว่าไม่มีต้นทุน การบันทึกนี้ใช้คำนวณรายงาน</p><div className="space-y-4">{report.payments.map(payment => <PaymentCosts key={payment.id} payment={payment} onSaved={() => { void reload(); }} />)}</div></details>}
            <p className="text-sm leading-6 text-slate-400">เป้าหมายทดลอง: ผู้เติมแพ็ก 249 บาทขึ้นไป 10 รายใน 30 วันหลังเปิดแผน ตัวเลขนี้เป็นเป้าหมายการทดลอง ยังไม่ใช่ประมาณการยอดขาย</p>
        </>}
    </section>;
}

function PaymentCosts({ payment, onSaved }: { payment: CommerceMetrics['payments'][number]; onSaved: () => void }) {
    const [fee, setFee] = useState(payment.gateway_fee_satang === null ? '' : String(payment.gateway_fee_satang / 100));
    const [cost, setCost] = useState(payment.service_cost_satang === null ? '' : String(payment.service_cost_satang / 100));
    const [message, setMessage] = useState(''), [busy, setBusy] = useState(false);
    async function save(event: FormEvent) {
        event.preventDefault(); setBusy(true); setMessage('');
        try {
            const response = await fetch('/api/admin/commerce/costs', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: payment.id, gatewayFeeSatang: Math.round(Number(fee) * 100), serviceCostSatang: Math.round(Number(cost) * 100) }) });
            const payload = await response.json();
            if (!response.ok || !payload.success) throw new Error(payload.error ?? 'บันทึกไม่สำเร็จ');
            setMessage('บันทึกแล้ว'); onSaved();
        } catch (reason) { setMessage(reason instanceof Error ? reason.message : 'บันทึกไม่สำเร็จ'); }
        finally { setBusy(false); }
    }
    return <form onSubmit={save} className="flex flex-wrap items-end gap-3 border-b border-slate-800 pb-4"><p className="min-w-40 self-center text-sm leading-6 text-slate-300">{payment.id.slice(0, 8)} · {money(payment.gross_satang / 100)} บาท</p><label className="text-sm text-slate-300">ค่ารับชำระ<input type="number" min="0" step="0.01" required value={fee} onChange={event => setFee(event.target.value)} className="mt-2 block min-h-11 w-32 rounded-lg border border-slate-600 bg-slate-900 px-3 text-slate-100" /></label><label className="text-sm text-slate-300">ต้นทุนบริการ<input type="number" min="0" step="0.01" required value={cost} onChange={event => setCost(event.target.value)} className="mt-2 block min-h-11 w-32 rounded-lg border border-slate-600 bg-slate-900 px-3 text-slate-100" /></label><button disabled={busy} className="min-h-11 rounded-lg border border-slate-500 px-4 text-sm font-semibold text-slate-100 disabled:opacity-50">บันทึก</button><span role="status" className="text-sm text-slate-300">{message}</span></form>;
}
