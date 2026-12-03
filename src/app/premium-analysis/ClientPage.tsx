'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Heart, Loader2, LockKeyhole, RefreshCw, Sparkles } from 'lucide-react';
import { supabase } from '@/utils/supabase';
import { calculateEffectiveCredits } from '@/utils/credits';
import { consumePremiumSurnamePrefill } from '@/utils/premiumAnalysisPrefill';
import { getGrowthContext, trackEvent } from '@/lib/analytics';
import { hasPremiumAccess, namingDays, premiumInputSchema, topupPath, type NamingIntent, type PremiumInput } from '@/lib/commerce';
import type { PremiumResult } from '@/utils/premiumAnalysisUtils';
import { SoftYellowGlowBackground } from '@/components/ui/background-components';
import { PremiumAnalysisNameDetails } from './PremiumAnalysisNameDetails';

const CertificateGenerator = dynamic(() => import('@/components/CertificateGenerator').then(module => module.CertificateGenerator), { ssr: false });
const STORAGE_KEY = 'namemongkol:premium-journey:v1';
const COMPARISON_DRAFT_KEY = 'namemongkol:comparison-draft:v1';
const dayLabels = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธกลางวัน', 'พุธกลางคืน', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
const focusLabels = { WEALTH: 'การเงิน', JOB: 'การงาน', HEALTH: 'สุขภาพ', LOVE: 'ความรัก', PATRON: 'การอุปถัมภ์' };
const fieldClass = 'mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 outline-none transition-colors focus:border-amber-600 focus:ring-2 focus:ring-amber-500/20';
type Preview = { draftId: string; token: string; input: PremiumInput; preview: PremiumResult[]; total: number; day: string; expiresAt: string; unlocked?: boolean; results?: PremiumResult[] };

export default function ClientPage() {
    const router = useRouter(), params = useSearchParams();
    const [input, setInput] = useState<PremiumInput>(() => premiumInputSchema.parse({ surname: 'รอกรอก' }));
    const [surname, setSurname] = useState('');
    const [useBirthDate, setUseBirthDate] = useState(false);
    const [preview, setPreview] = useState<Preview | null>(null);
    const [results, setResults] = useState<PremiumResult[] | null>(null);
    const [favorites, setFavorites] = useState<string[]>([]);
    const [member, setMember] = useState<{ id: string | null; tier: string; credits: number | null }>({ id: null, tier: 'free', credits: null });
    const [busy, setBusy] = useState(false), [error, setError] = useState(''), [confirmUnlock, setConfirmUnlock] = useState(false);
    const [storageWarning, setStorageWarning] = useState('');
    const requestId = useRef<string | null>(null), inFlight = useRef(false), initialized = useRef(false);
    const segment = input.segment;

    const saveJourney = useCallback((value: Preview, selected: string[] = []) => {
        try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ draftId: value.draftId, token: value.token, input: value.input, favorites: selected, savedAt: Date.now() })); return true; }
        catch { setStorageWarning('เบราว์เซอร์ไม่อนุญาตให้เก็บข้อมูลชั่วคราว กรุณาเปิดการจัดเก็บข้อมูลก่อนเข้าสู่ระบบเพื่อกลับมาชุดเดิม'); return false; }
    }, []);

    useEffect(() => {
        let active = true;
        async function syncMember() {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) { if (active) setMember({ id: null, tier: 'free', credits: 0 }); return; }
            const { data, error: profileError } = await supabase.from('user_profiles').select('tier,credits,welcome_credits,welcome_credits_granted_at').eq('id', user.id).maybeSingle();
            if (active) setMember({ id: user.id, tier: data?.tier ?? 'free', credits: profileError || !data ? null : calculateEffectiveCredits(data) });
        }
        void syncMember();
        const { data: { subscription } } = supabase.auth.onAuthStateChange(event => {
            if (event === 'SIGNED_OUT') {
                setResults(null); setPreview(null); setFavorites([]);
                try { sessionStorage.removeItem(STORAGE_KEY); } catch { /* Storage unavailable */ }
            }
            window.setTimeout(() => { if (active) void syncMember(); }, 0);
        });
        const refresh = () => { void syncMember(); };
        window.addEventListener('force_credits_update', refresh);
        return () => { active = false; subscription.unsubscribe(); window.removeEventListener('force_credits_update', refresh); };
    }, []);

    useEffect(() => {
        if (initialized.current) return;
        initialized.current = true;
        const selectedIntent: NamingIntent = params.get('intent') === 'rename' ? 'rename' : 'baby';
        const selectedDay = namingDays.find(day => day === params.get('day')) ?? 'monday';
        setInput(current => ({ ...current, segment: selectedIntent, day: selectedDay, gender: params.get('gender') === 'female' ? 'female' : params.get('gender') === 'male' ? 'male' : 'all' }));
        void trackEvent('funnel.naming.offer_view', { metadata: { segment: selectedIntent } });
        let stored: { draftId?: string; token?: string; input?: unknown; favorites?: string[]; savedAt?: number } | null = null;
        try { stored = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null'); } catch { /* Start a new journey */ }
        const resume = params.has('draftId') || !params.has('intent');
        const draftId = params.get('draftId') ?? (resume ? stored?.draftId : undefined);
        const parsedInput = premiumInputSchema.safeParse(stored?.input);
        if (resume && parsedInput.success && stored?.savedAt && Date.now() - stored.savedAt < 30 * 86_400_000) {
            setInput(parsedInput.data); setSurname(parsedInput.data.surname); setUseBirthDate(Boolean(parsedInput.data.birthDate));
        } else {
            const prefill = consumePremiumSurnamePrefill(window.sessionStorage);
            if (prefill) setSurname(prefill);
        }
        if (!draftId || !/^[0-9a-f-]{36}$/i.test(draftId)) return;
        setBusy(true);
        const token = stored?.draftId === draftId ? stored.token ?? '' : '';
        fetch(`/api/premium-analysis/drafts/${draftId}`, { headers: token ? { 'x-draft-token': token } : {}, cache: 'no-store' })
            .then(async response => {
                const payload = await response.json();
                if (!response.ok || !payload.success) throw new Error(payload.error ?? 'ไม่สามารถเปิดชุดเดิมได้');
                const restored = { ...payload, token } as Preview;
                setPreview(restored); setInput(restored.input); setSurname(restored.input.surname); setUseBirthDate(Boolean(restored.input.birthDate));
                setFavorites((stored?.favorites ?? []).filter(name => typeof name === 'string').slice(0, 5));
                if (payload.unlocked) setResults(payload.results);
            }).catch(reason => setError(reason instanceof Error ? reason.message : 'ไม่สามารถเปิดชุดเดิมได้')).finally(() => setBusy(false));
    }, [params]);

    const setSegment = (value: NamingIntent) => {
        if (busy) return;
        setInput(current => ({ ...current, segment: value })); setPreview(null); setResults(null); setError(''); setConfirmUnlock(false); setFavorites([]);
        try { sessionStorage.removeItem(STORAGE_KEY); } catch { /* Storage unavailable */ }
        router.replace(`/premium-analysis?intent=${value}`, { scroll: false });
        void trackEvent('funnel.naming.intent_select', { metadata: { segment: value } });
    };

    async function getPreview(event?: FormEvent, nextBatch = false) {
        event?.preventDefault();
        if (inFlight.current) return;
        const parsed = premiumInputSchema.safeParse({ ...input, surname, birthDate: useBirthDate ? input.birthDate : null, excludedNames: nextBatch ? [...new Set([...input.excludedNames, ...(results ?? []).map(item => item.name)])].slice(-200) : [] });
        if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'กรุณาตรวจสอบข้อมูล'); return; }
        inFlight.current = true; setBusy(true); setError(''); setConfirmUnlock(false);
        try {
            const response = await fetch('/api/premium-analysis/preview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ input: parsed.data, context: { ...getGrowthContext(), segment } }) });
            const payload = await response.json();
            if (!response.ok || !payload.success) throw new Error(payload.error ?? 'ไม่สามารถดูตัวอย่างได้');
            const value = payload as Preview;
            setInput(parsed.data); setPreview(value); setResults(null); setFavorites([]); requestId.current = null;
            saveJourney(value); router.replace(`/premium-analysis?intent=${segment}&draftId=${value.draftId}`, { scroll: false });
            window.setTimeout(() => document.getElementById('name-preview')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
        } catch (reason) { setError(reason instanceof Error ? reason.message : 'ไม่สามารถดูตัวอย่างได้'); }
        finally { inFlight.current = false; setBusy(false); }
    }

    function returnPath() { return `/premium-analysis?intent=${segment}${preview ? `&draftId=${preview.draftId}` : ''}`; }
    function continueToPurchase() {
        if (!preview || !saveJourney(preview, favorites)) return;
        const destination = topupPath({ segment, returnTo: returnPath() });
        void trackEvent('funnel.naming.topup_open', { metadata: { segment, package_id: 'tier_pro' } });
        router.push(member.id ? destination : `/login?redirect=${encodeURIComponent(destination)}`);
    }

    async function unlock() {
        if (!preview || inFlight.current) return;
        if (!member.id) {
            continueToPurchase();
            return;
        }
        if (!hasPremiumAccess(member.tier) || (member.credits !== null && member.credits < 30)) { continueToPurchase(); return; }
        if (member.credits === null) { setError('ยังตรวจสอบเครดิตไม่ได้ กรุณาลองใหม่'); return; }
        if (!confirmUnlock) { setConfirmUnlock(true); return; }
        inFlight.current = true; setBusy(true); setError('');
        requestId.current ??= crypto.randomUUID();
        try {
            const response = await fetch('/api/premium-analysis/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ draftId: preview.draftId, token: preview.token, requestId: requestId.current }) });
            const payload = await response.json();
            if (!response.ok || !payload.success) throw new Error(payload.error ?? 'ไม่สามารถเปิดชุดเต็มได้');
            setResults(payload.results); setConfirmUnlock(false);
            setMember(current => ({ ...current, credits: payload.remainingCredits }));
            window.dispatchEvent(new Event('force_credits_update'));
        } catch (reason) { setError(reason instanceof Error ? reason.message : 'ไม่สามารถเปิดชุดเต็มได้ กรุณาลองชุดเดิมอีกครั้ง'); }
        finally { inFlight.current = false; setBusy(false); }
    }

    function favorite(name: string) {
        if (!preview) return;
        const next = favorites.includes(name) ? favorites.filter(item => item !== name) : favorites.length < 5 ? [...favorites, name] : favorites;
        setFavorites(next); saveJourney(preview, next);
    }
    function compareFavorites() {
        if (!preview || favorites.length < 2) return;
        try { sessionStorage.setItem(COMPARISON_DRAFT_KEY, JSON.stringify({ names: favorites, surname: preview.input.surname, day: preview.day })); router.push('/compare-names'); }
        catch { setError('กรุณาอนุญาตให้เบราว์เซอร์เก็บข้อมูลชั่วคราวเพื่อส่งชื่อไปเปรียบเทียบ'); }
    }

    const visibleResults = results ?? preview?.preview ?? [];
    return (
        <SoftYellowGlowBackground className="min-h-screen text-[#172033]">
            <main className="mx-auto max-w-6xl px-4 pb-24 pt-10 sm:px-6 md:pt-32">
                <header className="max-w-3xl">
                    <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-[#856125]"><Sparkles size={18} aria-hidden="true" /> ชื่อที่เข้ากับคุณและนามสกุล</p>
                    <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl md:text-5xl">{segment === 'baby' ? 'คัดชื่อให้ลูก ด้วยความหมายที่คุณเลือก' : 'ชื่อใหม่ที่ตรงกับเป้าหมายของคุณ'}</h1>
                    <p className="mt-5 max-w-[65ch] text-base leading-7 text-[#5a5a82]">ดูตัวอย่างเฉพาะนามสกุล 3 ชื่อก่อนสมัคร พร้อมคะแนนและเหตุผลประกอบ แล้วค่อยเลือกเปิดชุดเต็มด้วยเครดิต</p>
                    <p className="mt-3 text-sm font-semibold text-[#856125]">แพ็กเริ่ม 249 บาท · ชุดเต็มครั้งละ 30 เครดิต · สูงสุด 20 ชื่อต่อชุด</p>
                </header>

                <div className="my-8 flex flex-wrap gap-3" aria-label="เป้าหมายการคัดชื่อ">
                    {([['baby', 'ตั้งชื่อให้ลูก'], ['rename', 'เปลี่ยนชื่อของฉัน']] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={segment === value} onClick={() => setSegment(value)} className={`min-h-12 rounded-full border px-5 py-3 text-base font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${segment === value ? 'border-[#172033] bg-[#172033] text-amber-200' : 'border-slate-300 bg-white text-slate-700 hover:border-amber-600'}`}>{label}</button>)}
                </div>

                <form onSubmit={getPreview} className="grid gap-6 border-y border-slate-200 py-8 md:grid-cols-2">
                    <div>
                        <label htmlFor="naming-surname" className="text-base font-semibold">{segment === 'baby' ? 'นามสกุลของลูก' : 'นามสกุลของคุณ'}</label>
                        <input id="naming-surname" name="surname" autoComplete="family-name" required maxLength={100} value={surname} onChange={event => setSurname(event.target.value)} className={fieldClass} placeholder="กรอกนามสกุลเพื่อคัดชื่อให้เข้ากัน" />
                    </div>
                    <div>
                        <label htmlFor="naming-gender" className="text-base font-semibold">ลักษณะชื่อที่สนใจ</label>
                        <select id="naming-gender" value={input.gender} onChange={event => setInput(current => ({ ...current, gender: event.target.value as PremiumInput['gender'] }))} className={fieldClass}><option value="all">ทุกชื่อ รวมชื่อใช้ได้ทุกเพศ</option><option value="female">ชื่อผู้หญิงและชื่อใช้ได้ทุกเพศ</option><option value="male">ชื่อผู้ชายและชื่อใช้ได้ทุกเพศ</option></select>
                    </div>
                    <div className="space-y-3">
                        <label className="flex min-h-11 items-center gap-3 text-base font-semibold"><input type="checkbox" checked={useBirthDate} onChange={event => setUseBirthDate(event.target.checked)} className="h-5 w-5 accent-amber-700" /> ทราบวันเดือนปีเกิด</label>
                        {useBirthDate ? <><label htmlFor="naming-date" className="text-sm text-slate-600">วันเดือนปีเกิด</label><input id="naming-date" type="date" required min="1907-01-01" max="2047-12-31" value={input.birthDate ?? ''} onChange={event => setInput(current => ({ ...current, birthDate: event.target.value || null }))} className={fieldClass} /><label htmlFor="naming-time" className="block text-sm text-slate-600">เวลาเกิด หากไม่ทราบให้เว้นว่าง</label><input id="naming-time" type="time" value={input.birthTime ?? ''} onChange={event => setInput(current => ({ ...current, birthTime: event.target.value || null }))} className={fieldClass} /><p className="text-sm leading-6 text-slate-600">หากไม่ทราบเวลา จะใช้ 12:00 น. เป็นสมมติฐานในการเลือกวันทางโหราศาสตร์</p></> : <><label htmlFor="naming-day" className="block text-sm text-slate-600">วันเกิดที่ต้องการใช้เป็นเงื่อนไข</label><select id="naming-day" value={input.day} onChange={event => setInput(current => ({ ...current, day: event.target.value as PremiumInput['day'] }))} className={fieldClass}>{namingDays.map((day, index) => <option key={day} value={day}>{dayLabels[index]}</option>)}</select><p className="text-sm leading-6 text-slate-600">ถ้ายังไม่ทราบวันเกิดจริง ผลนี้เป็นตัวอย่างตามวันที่เลือก คุณกลับมาคัดใหม่เมื่อทราบข้อมูลได้</p></>}
                    </div>
                    <div>
                        <label htmlFor="naming-focus" className="text-base font-semibold">ด้านที่อยากให้ใช้จัดลำดับชื่อ</label>
                        <select id="naming-focus" value={input.focus} onChange={event => setInput(current => ({ ...current, focus: event.target.value as PremiumInput['focus'] }))} className={fieldClass}>{Object.entries(focusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
                        <p className="mt-3 max-w-[55ch] text-sm leading-6 text-slate-600">ระบบตรวจอักษรกาลกิณีและเลขศาสตร์ร่วมกับนามสกุล แล้วจัดลำดับตามเป้าหมายที่เลือก</p>
                    </div>
                    <div className="md:col-span-2"><button disabled={busy} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#c9933a] px-6 py-3 text-base font-bold text-[#211506] transition-colors hover:bg-[#d4a54e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-700 focus-visible:ring-offset-2 disabled:opacity-60 sm:w-auto">{busy ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Sparkles size={18} aria-hidden="true" />}ดูตัวอย่างชื่อฟรี 3 ชื่อ</button><span className="mt-3 block text-sm text-slate-600 sm:ml-4 sm:inline">ยังไม่ต้องสมัครและไม่ใช้เครดิต</span></div>
                </form>

                <div aria-live="polite" className="mt-5">{error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-base leading-7 text-red-800">{error}</p>}{storageWarning && <p role="status" className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">{storageWarning}</p>}{busy && <p className="mt-3 text-sm text-slate-600">กำลังเตรียมข้อมูล กรุณารอสักครู่…</p>}</div>

                {preview && <section id="name-preview" aria-labelledby="preview-title" className="scroll-mt-28 pt-10">
                    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
                        <div><p className="mb-2 text-sm font-semibold text-[#856125]">{results ? 'ชุดชื่อของคุณ' : 'ตัวอย่างที่คัดจากเงื่อนไขของคุณ'}</p><h2 id="preview-title" className="break-words text-2xl font-bold sm:text-3xl">ชื่อที่เข้ากับนามสกุล “{preview.input.surname}”</h2><p className="mt-3 text-sm leading-6 text-slate-600">{dayLabels[namingDays.indexOf(preview.day as typeof namingDays[number])]} · เน้น{focusLabels[preview.input.focus]} · พบ {preview.total} ชื่อที่ตรงเงื่อนไข</p></div>
                        {member.id && <p className="text-sm text-slate-600">เครดิตพร้อมใช้ <strong className="text-slate-900">{member.credits ?? 'กำลังตรวจสอบ'}</strong></p>}
                    </div>
                    <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">{visibleResults.map(result => <article key={result.name} className="rounded-2xl border border-slate-700 bg-[#131e33] p-5 text-slate-100 sm:p-6">
                        <div className="mb-5 flex items-center justify-between gap-3"><span className="rounded-md border border-amber-300/40 px-2.5 py-1 text-sm font-semibold text-amber-200">เกรด {result.grade} · ผลรวม {result.totalScore}</span><button type="button" aria-label={`${favorites.includes(result.name) ? 'นำออกจาก' : 'เพิ่มใน'}ชื่อที่ชอบ ${result.name}`} aria-pressed={favorites.includes(result.name)} onClick={() => favorite(result.name)} className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-amber-200 hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"><Heart size={20} fill={favorites.includes(result.name) ? 'currentColor' : 'none'} aria-hidden="true" /></button></div>
                        <h3 className="mb-3 break-words text-3xl font-bold">{result.name}</h3><PremiumAnalysisNameDetails result={result} />
                        <ul className="mt-4 space-y-2 border-t border-slate-700 pt-4">{result.notes.map(note => <li key={note} className="flex gap-2 text-sm leading-6 text-slate-300"><Check size={16} className="mt-1 shrink-0 text-amber-200" aria-hidden="true" />{note}</li>)}</ul>
                        {results && <div className="mt-5"><CertificateGenerator name={result.name} surname={preview.input.surname} grade={result.grade} totalScore={result.totalScore} day={preview.day} prediction={{ level: `เกรด ${result.grade}`, desc: result.meaning }} compact /></div>}
                    </article>)}</div>

                    {!results && preview.total > 3 && <div className="mt-6 rounded-2xl border border-amber-300/50 bg-[#172033] p-6 text-slate-100 sm:p-8">
                        <div className="max-w-2xl"><p className="mb-3 flex items-center gap-2 text-sm font-semibold text-amber-200"><LockKeyhole size={17} aria-hidden="true" />ยังมีอีก {preview.total - 3} ชื่อในชุดนี้</p><h3 className="text-2xl font-bold">เลือกชื่อที่มั่นใจ จากชุดเต็มพร้อมเหตุผล</h3><p className="mt-3 text-base leading-7 text-slate-300">เปิดครบ {preview.total} ชื่อ รวมตัวอย่าง 3 ชื่อด้านบน บันทึกชื่อที่ชอบ และนำไปเปรียบเทียบก่อนตัดสินใจ</p><p className="mt-3 text-sm leading-6 text-slate-300">ใช้ 30 เครดิตเมื่อเปิดชุดเต็ม · แพ็ก 249 บาทได้ 350 เครดิต · เปิดชุดเดิมซ้ำได้ตามระยะเก็บประวัติโดยไม่ใช้เครดิตเพิ่ม</p></div>
                        {confirmUnlock ? <div role="group" aria-label="ยืนยันการใช้เครดิต" className="mt-6 border-t border-slate-600 pt-5"><p className="mb-4 text-base font-semibold">ใช้ 30 เครดิต · คงเหลือ {(member.credits ?? 0) - 30} เครดิตหลังเปิดชุดนี้</p><div className="flex flex-wrap gap-3"><button onClick={() => void unlock()} disabled={busy} className="min-h-12 rounded-xl bg-amber-300 px-6 py-3 font-bold text-[#172033] focus-visible:ring-2 focus-visible:ring-amber-100 disabled:opacity-60">{busy ? 'กำลังเปิดชุดชื่อ…' : 'ยืนยันใช้ 30 เครดิต'}</button><button onClick={() => setConfirmUnlock(false)} disabled={busy} className="min-h-12 rounded-xl border border-slate-500 px-5 py-3 font-semibold">กลับไปดูตัวอย่าง</button></div></div> : <div className="mt-6 flex flex-wrap items-center gap-4"><button type="button" onClick={() => void unlock()} disabled={busy || member.credits === null} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#c9933a] px-6 py-3 text-base font-bold text-[#211506] transition-colors hover:bg-[#d4a54e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 disabled:opacity-60">{member.id && hasPremiumAccess(member.tier) && (member.credits ?? 0) >= 30 ? 'เปิดชุดเต็ม · 30 เครดิต' : 'เลือกแพ็กเริ่ม 249 บาท'}<ArrowRight size={18} aria-hidden="true" /></button>{!member.id && <button type="button" onClick={() => { if (saveJourney(preview, favorites)) router.push(`/login?redirect=${encodeURIComponent(returnPath())}`); }} className="min-h-12 px-2 py-3 text-sm font-semibold text-slate-200 underline underline-offset-4">มีบัญชีและเครดิตแล้ว เข้าสู่ระบบ</button>}</div>}
                    </div>}
                    {!results && preview.total <= 3 && <p className="mt-5 rounded-xl bg-emerald-50 p-4 text-base text-emerald-900">พบเพียง {preview.total} ชื่อในเงื่อนไขนี้ จึงเปิดให้ดูครบโดยไม่ใช้เครดิต</p>}
                    {favorites.length > 0 && <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-y border-slate-200 py-5"><p className="text-sm leading-6 text-slate-700">ชื่อที่ชอบ {favorites.length}/5: {favorites.join(' · ')}</p><button type="button" disabled={favorites.length < 2} onClick={compareFavorites} className="min-h-11 rounded-xl border border-slate-300 bg-white px-5 py-3 font-semibold text-slate-800 disabled:opacity-50">เปรียบเทียบชื่อที่ชอบ {favorites.length >= 2 ? '→' : '(เลือกอย่างน้อย 2 ชื่อ)'}</button></div>}
                    {results && <div className="mt-6 flex flex-wrap items-center gap-4"><p className="flex items-center gap-2 text-sm font-semibold text-emerald-800"><CheckCircle2 size={18} aria-hidden="true" />เปิดชุดชื่อสำเร็จ เก็บไว้ในประวัติแล้ว</p><Link href="/history" className="min-h-11 px-2 py-3 text-sm font-semibold underline underline-offset-4">ดูประวัติของฉัน</Link><button type="button" onClick={() => void getPreview(undefined, true)} disabled={busy} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold disabled:opacity-50"><RefreshCw size={16} aria-hidden="true" />ดูตัวอย่างชุดถัดไปฟรี</button></div>}
                    <p className="mt-6 max-w-[75ch] text-sm leading-6 text-slate-600">ผลคัดชื่อเป็นข้อมูลตามศาสตร์ความเชื่อเพื่อประกอบการพิจารณา โปรดเลือกชื่อโดยคำนึงถึงความหมาย การออกเสียง และความเหมาะสมในการใช้จริง</p>
                </section>}

                {!preview && <section className="mt-12 grid gap-6 border-b border-slate-200 pb-10 sm:grid-cols-3" aria-label="สิ่งที่จะได้รับ">{[['คัดร่วมกับนามสกุล', 'ดูคะแนนชื่อและนามสกุลร่วมกัน พร้อมตรวจอักษรตามวันที่เลือก'], ['มีเหตุผลประกอบทุกชื่อ', 'เห็นเกรด ผลรวม และเหตุผลที่ระบบจัดลำดับให้คุณ'], ['เลือกก่อนตัดสินใจ', 'บันทึกชื่อที่ชอบแล้วนำมาเปรียบเทียบ 2–3 ชื่อฟรี']].map(([title, description]) => <div key={title}><h2 className="text-lg font-bold">{title}</h2><p className="mt-2 text-base leading-7 text-slate-600">{description}</p></div>)}</section>}
                <Link href="/name-check" className="mt-8 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-700"><ArrowLeft size={16} aria-hidden="true" />กลับไปวิเคราะห์ชื่อเดิมฟรี</Link>
            </main>
        </SoftYellowGlowBackground>
    );
}
