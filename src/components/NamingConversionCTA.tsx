import Link from 'next/link';
import { ArrowRight, Sparkles } from 'lucide-react';
import type { NamingIntent } from '@/lib/commerce';

export function NamingConversionCTA({ intent = 'baby', mondayGirl = false }: { intent?: NamingIntent; mondayGirl?: boolean }) {
    const params = new URLSearchParams({ intent });
    if (mondayGirl) { params.set('day', 'monday'); params.set('gender', 'female'); }
    return <section className="my-7 rounded-2xl border border-amber-400/40 bg-[#172033] p-5 text-slate-100 sm:p-7" aria-label="ลองคัดชื่อเฉพาะนามสกุล">
        <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-amber-200"><Sparkles size={17} aria-hidden="true" />จากไอเดียชื่อ สู่ชื่อที่เข้ากับนามสกุล</p>
        <h2 className="text-xl font-bold leading-8 sm:text-2xl">{intent === 'baby' ? 'ชื่อไหนเข้ากับนามสกุลของลูกคุณ?' : 'ลองดูชื่อใหม่ที่เข้ากับนามสกุลของคุณ'}</h2>
        <p className="mt-3 max-w-[65ch] text-base leading-7 text-slate-300">คัดตามเงื่อนไขวันเกิดและนามสกุล พร้อมคะแนนและเหตุผล ดูตัวอย่าง 3 ชื่อฟรีก่อนสมัคร แล้วค่อยเลือกแพ็กเริ่ม 249 บาท</p>
        <Link prefetch={false} href={`/premium-analysis?${params}`} data-track="funnel.naming.entry_click" data-track-meta={JSON.stringify({ segment: intent })} className="mt-5 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#c9933a] px-5 py-3 text-base font-bold text-[#211506] transition-colors hover:bg-[#d4a54e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200">{intent === 'baby' ? 'ลองคัดชื่อกับนามสกุลของลูก' : 'ดูตัวอย่างชื่อใหม่ของฉัน'}<ArrowRight size={18} aria-hidden="true" /></Link>
    </section>;
}
