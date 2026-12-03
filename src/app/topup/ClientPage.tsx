'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Loader2, ShieldCheck, Sparkles } from 'lucide-react';
import { createPromptPayCheckoutSession, verifyPromptPayTransaction } from '@/app/actions/stripe';
import { namingIntentSchema, pricingTierSchema, premiumRuns, safeReturnPath, type PricingTier } from '@/lib/commerce';
import { getGrowthContext, trackEvent } from '@/lib/analytics';
import { supabase } from '@/utils/supabase';
import ManualPaymentModal from '@/components/ManualPaymentModal';

type Order = { id: string; expires_at: string; price: number; credits: number; name: string; packageId: string };

export default function TopUpPage({ gateway, promptpayNumber }: { gateway: string; promptpayNumber?: string }) {
    const params = useSearchParams(), router = useRouter();
    const intent = namingIntentSchema.safeParse(params.get('intent'));
    const segment = intent.success ? intent.data : undefined;
    const returnTo = safeReturnPath(params.get('returnTo'));
    const [tiers, setTiers] = useState<PricingTier[]>([]), [busy, setBusy] = useState(false), [error, setError] = useState('');
    const [order, setOrder] = useState<Order | null>(null), [receipt, setReceipt] = useState<number | null>(null);
    const [loadingTiers, setLoadingTiers] = useState(true);
    const inFlight = useRef(false), verified = useRef<string | null>(null);
    const sessionId = params.get('session_id');

    const loadTiers = useCallback(async () => {
        setLoadingTiers(true); setError('');
        try {
            const response = await fetch('/api/pricing');
            const payload = await response.json();
            const parsed = pricingTierSchema.array().safeParse(payload.tiers);
            if (!response.ok || !payload.success || !parsed.success || parsed.data.length === 0) throw new Error('ยังโหลดแพ็กเกจไม่ได้ กรุณาลองใหม่');
            setTiers(parsed.data);
        } catch (reason) { setError(reason instanceof Error ? reason.message : 'ไม่สามารถโหลดแพ็กเกจได้'); }
        finally { setLoadingTiers(false); }
    }, []);
    useEffect(() => { void loadTiers(); }, [loadTiers]);
    useEffect(() => { void trackEvent('funnel.topup.offer_view', { metadata: { ...(segment ? { segment } : {}) } }); }, [segment]);

    const verify = useCallback(async () => {
        if (!sessionId || inFlight.current) return;
        inFlight.current = true; setBusy(true); setError('');
        try {
            const result = await verifyPromptPayTransaction(sessionId);
            if (!result.success || typeof result.credits !== 'number') throw new Error(result.message ?? 'ยังยืนยันเครดิตไม่ได้');
            setReceipt(result.credits); window.dispatchEvent(new Event('force_credits_update'));
        } catch (reason) { setError(reason instanceof Error ? reason.message : 'ไม่สามารถตรวจสอบรายการได้'); }
        finally { inFlight.current = false; setBusy(false); }
    }, [sessionId]);
    useEffect(() => {
        if (gateway === 'stripe' && params.get('payment_status') === 'success' && sessionId && verified.current !== sessionId) { verified.current = sessionId; void verify(); }
    }, [gateway, params, sessionId, verify]);

    async function selectTier(tier: PricingTier) {
        if (inFlight.current) return;
        inFlight.current = true; setBusy(true); setError('');
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user || user.is_anonymous) {
                const query = new URLSearchParams({ packageId: tier.id, returnTo });
                if (segment) query.set('intent', segment);
                router.push(`/login?redirect=${encodeURIComponent(`/topup?${query}`)}`); return;
            }
            const context = { ...getGrowthContext(), ...(segment ? { segment } : {}) };
            void trackEvent('funnel.payment.begin_checkout', { metadata: { ...context, package_id: tier.id } });
            if (gateway === 'stripe') {
                const result = await createPromptPayCheckoutSession(tier.id, context, returnTo);
                window.location.assign(result.url);
            } else {
                const response = await fetch('/api/topup/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ packageId: tier.id, context }) });
                const payload = await response.json();
                if (!response.ok || !payload.success) throw new Error(payload.error ?? 'ไม่สามารถเตรียมรายการได้');
                setOrder(payload.order);
            }
        } catch (reason) { setError(reason instanceof Error ? reason.message : 'ไม่สามารถเตรียมรายการได้'); }
        finally { inFlight.current = false; setBusy(false); }
    }

    const premiumTiers = tiers.filter(tier => tier.id !== 'tier_starter').sort((a, b) => a.price - b.price);
    const starter = tiers.find(tier => tier.id === 'tier_starter');
    return <div className="site-grid-surface min-h-screen text-[#172033]">
        <main className="mx-auto max-w-5xl px-4 pb-28 pt-8 sm:px-6 md:pt-32">
            <Link href={returnTo} className="mb-7 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-600"><ArrowLeft size={17} aria-hidden="true" />{returnTo.startsWith('/nicknames') ? 'กลับไปเลือกชื่อเล่น' : 'กลับไปใช้บริการ'}</Link>
            {receipt !== null ? <section aria-live="polite" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 sm:p-10"><CheckCircle2 size={36} className="mb-4 text-emerald-700" aria-hidden="true" /><h1 className="text-3xl font-bold text-emerald-950">เติมเครดิตสำเร็จ</h1><p className="mt-4 text-lg leading-8 text-emerald-900">รายการนี้ได้รับ {receipt.toLocaleString()} เครดิตและสิทธิ์ตามแพ็กเกจแล้ว กลับไปดูผลเดิมแล้วกดยืนยันก่อนใช้เครดิต</p><Link href={returnTo} className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#172033] px-6 py-3 font-bold text-amber-200">กลับไปเปิดชุดชื่อของฉัน<ArrowRight size={18} aria-hidden="true" /></Link></section> : <>
                <header className="max-w-3xl"><p className="mb-3 flex items-center gap-2 text-sm font-semibold text-[#856125]"><Sparkles size={18} aria-hidden="true" />เลือกแพ็กเกจที่เหมาะกับคุณ</p><h1 className="text-3xl font-extrabold leading-tight sm:text-4xl">{segment === 'baby' ? 'ให้ชื่อแรกของลูก เป็นชื่อที่คุณมั่นใจ' : segment === 'rename' ? 'เลือกชื่อใหม่ พร้อมเหตุผลประกอบการตัดสินใจ' : 'เติมเครดิต เพื่อคัดชื่อที่เข้ากับคุณ'}</h1><p className="mt-5 max-w-[65ch] text-base leading-7 text-slate-600">แพ็ก 249 และ 599 บาทเปิดบริการคัดชื่อเฉพาะนามสกุล ใช้ครั้งละ 30 เครดิต พร้อมบริการค้นชื่อ Pro และเปรียบเทียบชื่อ</p></header>
                <div aria-live="polite" className="mt-6">{error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-base leading-7 text-red-800"><p>{error}</p><button onClick={() => void (sessionId ? verify() : loadTiers())} disabled={busy} className="mt-2 min-h-11 font-semibold underline underline-offset-4">ลองตรวจสอบอีกครั้ง</button></div>}{busy && <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 size={16} className="animate-spin" aria-hidden="true" />กำลังตรวจสอบรายการ…</p>}</div>
                {loadingTiers ? <div role="status" className="mt-8 min-h-64 animate-pulse rounded-2xl bg-slate-100 p-8 text-slate-600">กำลังโหลดแพ็กเกจ…</div> : <div className="mt-8 grid gap-5 md:grid-cols-2">{premiumTiers.map(tier => <section key={tier.id} className={`flex flex-col rounded-2xl border bg-[#131e33] p-6 text-slate-100 sm:p-8 ${tier.id === 'tier_pro' ? 'border-amber-400 shadow-lg shadow-amber-900/5' : 'border-slate-700'}`}>
                    <div className="mb-6 flex min-h-7 items-center justify-between gap-3"><h2 className="text-xl font-bold">{tier.id === 'tier_pro' ? 'คัดชื่อให้มั่นใจ' : 'คัดชื่อได้มากขึ้น'}</h2>{tier.id === 'tier_pro' && <span className="rounded-full bg-amber-200 px-3 py-1 text-sm font-bold text-[#172033]">แพ็กแนะนำ</span>}</div>
                    <p className="text-4xl font-extrabold tracking-tight">{tier.price.toLocaleString()} <span className="text-base font-normal text-slate-300">บาท</span></p><p className="mt-2 text-lg font-semibold text-amber-200">{tier.credits.toLocaleString()} เครดิต · ชำระครั้งเดียว</p>
                    <ul className="my-6 space-y-4 border-y border-slate-700 py-6 text-base leading-7">{[`เปิดบริการคัดชื่อเฉพาะนามสกุล`, `คัดชื่อได้สูงสุด ${premiumRuns(tier.credits)} ครั้ง หากใช้กับบริการนี้ทั้งหมด`, 'สูงสุด 20 ชื่อต่อชุด พร้อมคะแนนและเหตุผล', `เก็บประวัติ ${tier.id === 'tier_whale' ? '90' : '30'} วัน`, 'ใช้เครดิตร่วมกับค้นชื่อ Pro และบริการอื่นได้'].map(benefit => <li key={benefit} className="flex gap-3"><Check size={18} className="mt-1 shrink-0 text-amber-200" aria-hidden="true" /><span>{benefit}</span></li>)}</ul>
                    <button onClick={() => void selectTier(tier)} disabled={busy || (gateway !== 'stripe' && !promptpayNumber)} className={`mt-auto inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 py-3 text-base font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-100 disabled:opacity-50 ${tier.id === 'tier_pro' ? 'bg-[#c9933a] text-[#211506] hover:bg-[#d4a54e]' : 'border border-slate-500 bg-slate-800 text-slate-100 hover:bg-slate-700'}`}>เลือกแพ็ก {tier.price.toLocaleString()} บาท<ArrowRight size={18} aria-hidden="true" /></button>
                </section>)}</div>}
                {gateway !== 'stripe' && !promptpayNumber && <p role="alert" className="mt-5 rounded-xl bg-amber-50 p-4 text-amber-900">ระบบรับชำระยังไม่พร้อม กรุณาลองใหม่ภายหลัง</p>}
                <p className="mt-5 text-sm leading-6 text-slate-600">เครดิตคัดชื่อคิดครั้งละ 30 เครดิต จำนวนครั้งข้างต้นลดลงเมื่อใช้เครดิตกับบริการอื่น เครดิตที่ซื้อไม่มีวันหมดอายุ และระบบขอยืนยันก่อนหักทุกครั้ง</p>
                <div className="mt-8 grid gap-5 border-y border-slate-200 py-6 sm:grid-cols-3">{[['ค้นชื่อ Pro', '15 เครดิต / สูงสุด 20 ชื่อ'], ['เปรียบเทียบ 4–5 ชื่อ', '10 เครดิต / ชุด'], ['รายงานสรุป PDF/CSV', '5 เครดิต / ชุด เพิ่มจากค่าเปรียบเทียบ']].map(([title, detail]) => <div key={title}><h3 className="font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{detail}</p></div>)}</div>
                {starter && <details className="mt-7 border-b border-slate-200 pb-6"><summary className="min-h-11 cursor-pointer py-3 text-base font-semibold text-slate-700">ต้องการเติมสำหรับบริการเดิม? {starter.price} บาท / {starter.credits} เครดิต</summary><p className="mt-2 text-sm leading-6 text-slate-600">ใช้กับค้นชื่อ Pro เปรียบเทียบชื่อ และบริการที่รองรับ โดยแพ็กนี้ยังไม่เปิดสิทธิ์คัดชื่อเฉพาะนามสกุล สมาชิกที่มีสิทธิ์ Pro หรือ VVIP อยู่แล้วคงสิทธิ์เดิม</p><button onClick={() => void selectTier(starter)} disabled={busy || (gateway !== 'stripe' && !promptpayNumber)} className="mt-4 min-h-12 rounded-xl border border-slate-300 bg-white px-5 py-3 font-semibold disabled:opacity-50">เติม {starter.price} บาท</button></details>}
                <p className="mt-7 flex items-start gap-2 text-sm leading-6 text-slate-600"><ShieldCheck size={19} className="mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" />ชำระผ่าน PromptPay ระบบตรวจสอบยอดและบัญชีผู้รับก่อนเพิ่มเครดิต หากการเชื่อมต่อขาด ให้ตรวจสอบรายการเดิมได้โดยไม่ต้องโอนซ้ำ</p>
            </>}
            {order && <ManualPaymentModal price={order.price} credits={order.credits} tierId={order.packageId} tierName={order.name} orderId={order.id} expiresAt={order.expires_at} promptpayNumber={promptpayNumber} onClose={() => setOrder(null)} onSuccess={() => { setReceipt(order.credits); setOrder(null); }} />}
        </main>
    </div>;
}
