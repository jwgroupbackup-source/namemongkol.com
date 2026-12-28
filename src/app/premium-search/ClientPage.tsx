'use client';
import Link from 'next/link';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Lock, Search, RotateCcw, SlidersHorizontal, CheckCircle2 } from 'lucide-react';
import { supabase } from '@/utils/supabase';
import { topupLabel, openTopup } from '@/services/confirmedDebit';
import { getPrediction } from '@/utils/getPrediction';
import { useRouter } from 'next/navigation';
import { useLanguage } from '@/components/LanguageProvider';
import { ShopRecommendations } from '@/components/shop/ShopRecommendations';
import {
    filterPremiumNames,
    getAvailablePremiumLetters,
    getUniquePremiumScores,
    groupPremiumNamesByLetter,
    PREMIUM_FREE_PREVIEW_COUNT,
    THAI_DAY_TO_KEY,
    type LeadingCharType,
} from './premiumSearchUtils';
import {
    deductCredits,
    getEffectiveUserCredits,
    savePremiumUnlockHistoryIfEligible,
} from '@/services/premiumSearchService';

// Import New Sub-components
import PremiumHeader from './components/PremiumHeader';
import PremiumNameCard from './components/PremiumNameCard';
import cardStyles from './components/PremiumNameCard.module.css';
import PremiumAlphabetBar from './components/PremiumAlphabetBar';
import PremiumSEOSection from './components/PremiumSEOSection';
import { PremiumSearchIntro } from './components/PremiumSearchIntro';
import { trackEvent } from '@/lib/analytics';
import { getPremiumUnlockOffer, PREMIUM_BATCH_SIZE, usePremiumNameCatalog } from '@/hooks/usePremiumNameCatalog';

const UNLOCK_PRICE = 15;

interface ScoreDropdownProps {
    value: string;
    onChange: (value: string) => void;
    scores: number[];
    disabled: boolean;
}

function ScoreDropdown({ value, onChange, scores, disabled }: ScoreDropdownProps) {
    const [open, setOpen] = useState(false);
    const rootRef = useRef<HTMLDivElement | null>(null);
    const { t } = useLanguage();
    const getScoreBadgeClass = (tone: string) => {
        if (tone.includes('emerald')) return 'border border-emerald-200 bg-emerald-100 text-emerald-800';
        if (tone.includes('rose')) return 'border border-rose-200 bg-rose-100 text-rose-700';
        return 'border border-amber-200 bg-amber-100 text-amber-800';
    };

    useEffect(() => {
        if (!open) return;
        const handlePointerDown = (event: MouseEvent | TouchEvent) => {
            const root = rootRef.current;
            if (root && event.target instanceof Node && !root.contains(event.target)) setOpen(false);
        };
        const handleKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
        document.addEventListener('mousedown', handlePointerDown);
        document.addEventListener('touchstart', handlePointerDown);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handlePointerDown);
            document.removeEventListener('touchstart', handlePointerDown);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [open]);

    useEffect(() => { if (disabled) setTimeout(() => setOpen(false), 0); }, [disabled]);

    const selectedLabel = value ? `${t('pages.premiumSearch.filters.scorePrefix') || ''} ${value}`.trim() : t('pages.premiumSearch.filters.scoreAny');

    return (
        <div ref={rootRef} className="relative">
            <button
                type="button"
                disabled={disabled}
                aria-expanded={open}
                aria-label={`${t('pages.premiumSearch.filters.scoreLabel')}: ${selectedLabel}`}
                onClick={() => setOpen(v => !v)}
                className={`flex min-h-11 w-full items-center justify-between rounded-lg border border-slate-600 bg-slate-800 px-3 py-2.5 text-sm font-semibold text-slate-100 transition-colors focus:border-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-300/20 disabled:cursor-not-allowed disabled:opacity-50 sm:px-4 ${open ? 'rounded-b-none border-b-transparent' : ''}`}
            >
                <span>{selectedLabel}</span>
                <ChevronDown className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-200 sm:h-4 sm:w-4 ${open ? 'rotate-180 text-amber-200' : ''}`} />
            </button>

            {open && !disabled && (
                <div className="absolute left-0 right-0 top-full z-50 mt-0 max-h-80 overflow-y-auto rounded-b-lg border border-t-0 border-slate-600 bg-slate-800 shadow-[0_20px_40px_rgba(15,23,42,0.35)] custom-scrollbar">
                    <button
                        type="button"
                        onClick={() => { onChange(''); setOpen(false); }}
                        className={`w-full border-b border-slate-700 px-4 py-3 text-left text-sm font-semibold transition-colors ${value === '' ? 'bg-amber-300 text-[#172033]' : 'text-slate-200 hover:bg-slate-700'}`}
                    >
                        {t('pages.premiumSearch.filters.scoreAny')}
                    </button>
                    {scores.map((score: number) => {
                        const { desc, color, level } = getPrediction(score);
                        return (
                            <button
                                key={score}
                                type="button"
                                onClick={() => { onChange(score.toString()); setOpen(false); }}
                                className={`group/item flex w-full items-center justify-between border-b border-slate-700 px-4 py-3 text-left transition-colors last:border-0 ${value === score.toString() ? 'bg-amber-300/90' : 'hover:bg-slate-700'}`}
                            >
                                <div className="flex flex-col flex-1 min-w-0 pr-4">
                                    <div className="flex items-center gap-2 mb-1">
                                        <span className={`font-bold transition-colors ${value === score.toString() ? 'text-[#172033]' : 'text-slate-100 group-hover/item:text-amber-100'}`}>
                                            {(t('pages.premiumSearch.filters.scorePrefix') || '').trim()} {score}
                                        </span>
                                        <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${getScoreBadgeClass(color)}`}>
                                            {level}
                                        </span>
                                    </div>
                                    <span className={`truncate text-xs transition-colors ${value === score.toString() ? 'text-[#5f4310]' : 'text-slate-400 group-hover/item:text-slate-300'}`}>
                                        {desc}
                                    </span>
                                </div>
                                {value === score.toString() && <div className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#172033]" />}
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

export default function ClientPage({ freeNamesCount }: { freeNamesCount: number }) {
    useEffect(() => {
        void trackEvent('funnel.premium.open');
    }, []);
    const router = useRouter();
    const { t } = useLanguage();
    
    const [selectedDay, setSelectedDay] = useState('All');
    const resultDay = THAI_DAY_TO_KEY[selectedDay];
    const [selectedGender, setSelectedGender] = useState('all');
    const [targetScore, setTargetScore] = useState('');
    const [leadingCharType, setLeadingCharType] = useState<LeadingCharType>('Any');

    const [selectedLetter, setSelectedLetter] = useState<string | null>(null);
    const [hasPickedLetter, setHasPickedLetter] = useState(false);
    const [unlockedCounts, setUnlockedCounts] = useState<Record<string, number>>({});
    const [isLoading, setIsLoading] = useState(false);
    const [userCredits, setUserCredits] = useState<number | null>(null);

    const dayOptions = useMemo(() => ([
        { value: 'All', label: t('pages.premiumSearch.filters.dayAll') },
        { value: 'อาทิตย์', label: t('pages.premiumSearch.days.sunday') },
        { value: 'จันทร์', label: t('pages.premiumSearch.days.monday') },
        { value: 'อังคาร', label: t('pages.premiumSearch.days.tuesday') },
        { value: 'พุธ(กลางวัน)', label: t('pages.premiumSearch.days.wednesday') },
        { value: 'พุธ(กลางคืน)', label: t('pages.premiumSearch.days.wednesday_night') },
        { value: 'พฤหัสบดี', label: t('pages.premiumSearch.days.thursday') },
        { value: 'ศุกร์', label: t('pages.premiumSearch.days.friday') },
        { value: 'เสาร์', label: t('pages.premiumSearch.days.saturday') },
    ]), [t]);

    const { names: allNames, publishedCount, latestAddedAt, loading: catalogLoading, retry } = usePremiumNameCatalog();

    const filteredNames = useMemo(() => {
        return filterPremiumNames(allNames, { selectedDay, selectedGender, targetScore, leadingCharType });
    }, [allNames, selectedDay, selectedGender, targetScore, leadingCharType]);

    const groupedByLetter = useMemo(() => {
        return groupPremiumNamesByLetter(filteredNames);
    }, [filteredNames]);

    const availableLetters = useMemo(() => getAvailablePremiumLetters(groupedByLetter), [groupedByLetter]);

    useEffect(() => {
        if (!selectedLetter || !availableLetters.includes(selectedLetter)) {
            setSelectedLetter(availableLetters.length > 0 ? availableLetters[0] : null);
        }
    }, [availableLetters, selectedLetter]);

    const uniqueScores = useMemo(() => {
        return getUniquePremiumScores(allNames, { selectedDay, selectedGender, targetScore: '', leadingCharType });
    }, [allNames, selectedDay, selectedGender, leadingCharType]);

    useEffect(() => {
        if (targetScore && !uniqueScores.includes(Number(targetScore))) setTargetScore('');
    }, [uniqueScores, targetScore]);

    const activeFilterCount = [
        selectedDay !== 'All',
        selectedGender !== 'all',
        Boolean(targetScore),
        leadingCharType !== 'Any',
    ].filter(Boolean).length;

    const resetFilters = () => {
        setHasPickedLetter(false);
        setSelectedDay('All');
        setSelectedGender('all');
        setTargetScore('');
        setLeadingCharType('Any');
    };

    // Replacing this object also invalidates confirmations pending across logout or navigation.
    const account = useRef<{ id: string } | null>(null);
    useEffect(() => {
        let refresh: number | undefined;
        const handleForceCreditsUpdate = async () => {
            const current = account.current;
            if (!current) return;
            const total = await getEffectiveUserCredits(current.id).catch(() => null);
            if (current === account.current) setUserCredits(total);
        };
        const { data: { subscription } } = supabase.auth.onAuthStateChange((_, session) => {
            const id = session?.user.is_anonymous ? undefined : session?.user.id;
            if (account.current?.id === id) return;
            account.current = id ? { id } : null;
            setUserCredits(null);
            setUnlockedCounts({});
            window.clearTimeout(refresh);
            if (id) refresh = window.setTimeout(handleForceCreditsUpdate, 0);
        });
        window.addEventListener('force_credits_update', handleForceCreditsUpdate);
        return () => {
            account.current = null;
            subscription.unsubscribe();
            window.clearTimeout(refresh);
            window.removeEventListener('force_credits_update', handleForceCreditsUpdate);
        };
    }, []);

    const unlockInProgress = useRef(false);
    const [unlockError, setUnlockError] = useState('');
    const performUnlock = async (letter: string) => {
        if (unlockInProgress.current || catalogLoading || publishedCount === null || letter !== selectedLetter) return;
        const offer = getPremiumUnlockOffer(groupedByLetter.get(letter) ?? [], unlockedCounts[letter] ?? 0);
        if (!offer) return;
        const amount = UNLOCK_PRICE;
        const current = account.current;
        unlockInProgress.current = true;
        setIsLoading(true);
        setUnlockError('');
        try {
            const Swal = (await import('sweetalert2')).default;
            const { data: { user }, error } = await supabase.auth.getUser();

            if (!user || user.is_anonymous) {
                const result = await Swal.fire({
                    title: t('pages.premiumSearch.alerts.loginTitle'),
                    text: t('pages.premiumSearch.alerts.loginText'),
                    icon: 'info',
                    showCancelButton: true,
                    confirmButtonText: t('pages.premiumSearch.alerts.loginConfirm'),
                    cancelButtonText: t('pages.premiumSearch.alerts.loginCancel'),
                    confirmButtonColor: '#f59e0b',
                    background: '#0f172a',
                    color: '#fff',
                    customClass: { popup: 'border border-white/10 rounded-2xl' }
                });
                if (result.isConfirmed) router.push('/login');
                return;
            }

            if (error || current?.id !== user.id || account.current !== current) {
                setUnlockError('ตรวจสอบบัญชีไม่สำเร็จ กรุณาเข้าสู่ระบบอีกครั้ง');
                return;
            }
            const credits = await getEffectiveUserCredits(user.id);
            if (credits === null || !Number.isFinite(credits) || account.current !== current) {
                setUnlockError('ตรวจสอบยอดเครดิตไม่สำเร็จ ยังไม่ได้หักเครดิต กรุณาลองอีกครั้ง');
                return;
            }
            setUserCredits(credits);
            if (credits < amount) {
                const result = await Swal.fire({
                    title: t('pages.premiumSearch.alerts.creditsTitle'),
                    text: t('pages.premiumSearch.alerts.creditsText'),
                    icon: 'warning',
                    showCancelButton: true,
                    confirmButtonText: process.env.NEXT_PUBLIC_CF_PREVIEW === '1' ? topupLabel : t('pages.premiumSearch.alerts.creditsConfirm'),
                    cancelButtonText: t('pages.premiumSearch.alerts.creditsCancel'),
                    confirmButtonColor: '#10b981',
                    cancelButtonColor: '#64748b',
                    background: '#0f172a',
                    color: '#fff',
                    iconColor: '#f59e0b',
                    customClass: { popup: 'border border-white/10 rounded-2xl' }
                });
                if (result.isConfirmed) {
                    void trackEvent('funnel.premium.topup_open');
                    openTopup(router);
                }
                return;
            }

            const confirmResult = await Swal.fire({
                title: `ยืนยันการปลดล็อก?`,
                text: `ใช้ ${amount} เครดิตเพื่อเปิดเพิ่ม ${offer.additionalCount} ชื่อ ในหมวด “${letter}” รวมแสดง ${offer.visibleCount} ชื่อ`,
                icon: 'question',
                showCancelButton: true,
                confirmButtonText: `ยืนยันใช้ ${amount} เครดิต`,
                cancelButtonText: 'ยกเลิก',
                confirmButtonColor: '#059669',
                cancelButtonColor: '#ef4444',
                background: '#0f172a',
                color: '#fff',
                iconColor: '#34d399',
                customClass: { popup: 'border border-white/10 rounded-2xl' }
            });

            if (!confirmResult.isConfirmed) return;
            const verified = await supabase.auth.getUser();
            if (verified.error || verified.data.user?.id !== current.id || verified.data.user.is_anonymous || account.current !== current) {
                setUnlockError('บัญชีเปลี่ยนหรือเซสชันหมดอายุ ยังไม่ได้หักเครดิต กรุณาลองอีกครั้ง');
                return;
            }

            void trackEvent('funnel.premium.unlock_confirm', {
                metadata: { amount },
            });

            try {
                const details = { userId: user.id, selectedDay, targetScore, leadingCharType, selectedLetter: letter, unlockedNames: offer.unlockedNames };
                const { recorded } = await deductCredits(amount, credits, details);
                if (account.current !== current) return;
                setUnlockedCounts(prev => ({ ...prev, [letter]: offer.visibleCount }));
                setUserCredits(credits - amount);
                window.dispatchEvent(new Event('force_credits_update'));
                let historyFailed = recorded === false;
                try {
                    await savePremiumUnlockHistoryIfEligible(details);
                } catch (historyError) {
                    console.warn('Premium unlock history could not be saved:', historyError);
                    historyFailed = true;
                }
                if (historyFailed && account.current === current) {
                    setUnlockError('ปลดล็อกสำเร็จแล้ว แต่บันทึกประวัติไม่สำเร็จ รายชื่อเปิดให้ดูแล้ว ไม่ต้องปลดล็อกซ้ำ');
                }
                void trackEvent('funnel.premium.unlock_success', {
                    metadata: { amount },
                });
            } catch (err) {
                console.error('Search Error:', err);
                await Swal.fire({
                    title: t('pages.premiumSearch.alerts.errorTitle'),
                    text: err instanceof Error ? err.message : t('pages.premiumSearch.alerts.errorText'),
                    icon: 'error',
                    confirmButtonText: 'OK',
                    background: '#0f172a',
                    color: '#fff'
                });
            }
        } catch (error) {
            console.error('Unable to prepare premium unlock:', error);
            setUnlockError('ไม่สามารถเตรียมการปลดล็อกได้ กรุณาลองใหม่อีกครั้ง');
        } finally {
            unlockInProgress.current = false;
            setIsLoading(false);
        }
    };

    return (
        <>
                    <PremiumHeader 
                        totalNames={publishedCount}
                        latestAddedAt={latestAddedAt}
                        filteredCount={filteredNames.length} 
                        availableLettersCount={availableLetters.length} 
                        credits={userCredits} 
                    />
                    <PremiumSearchIntro />

                    {/* Ultra Premium Filter Panel */}
                    <p className="text-sm text-slate-600">กำลังเลือกชื่อเล่น? <Link prefetch={false} href="/nicknames?group=aplus" className="inline-flex min-h-11 items-center font-bold text-amber-800 underline underline-offset-4">ดูชื่อเล่นมงคลเกรด A+</Link></p>
                    <section className="relative z-30 rounded-2xl border border-slate-700 bg-[#172033] shadow-[0_10px_26px_rgba(15,23,42,0.16)]">
                        <div className="relative">
                            
                            <div className="p-3 md:p-6">
                                <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-700 pb-2 md:mb-5 md:gap-3 md:pb-4">
                                    <div>
                                        <h2 className="flex items-center gap-2 text-base font-bold text-slate-50 md:gap-2.5 md:text-lg">
                                            <SlidersHorizontal className="h-4 w-4 shrink-0 text-amber-300 md:h-5 md:w-5" aria-hidden="true" />
                                            ปรับเงื่อนไขค้นหา
                                        </h2>
                                        <p className="mt-1 text-xs text-slate-300 md:mt-1.5">
                                            {activeFilterCount > 0 ? `กำลังใช้ ${activeFilterCount} ตัวกรอง` : 'เลือกวันเกิดเพื่อกรองอักษรนำ'}
                                        </p>
                                    </div>
                                <button
                                    type="button"
                                    onClick={resetFilters}
                                    disabled={isLoading || activeFilterCount === 0}
                                    aria-label="ล้างตัวกรอง"
                                    className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-2.5 text-xs font-bold text-slate-200 transition-colors hover:border-amber-300 hover:text-amber-200 disabled:cursor-not-allowed disabled:opacity-40 md:gap-2 md:px-3"
                                >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    <span className="md:hidden">ล้าง</span><span className="hidden md:inline">ล้างตัวกรอง</span>
                                </button>
                            </div>

                            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 sm:gap-4">
                                {/* Day Filter */}
                                <div className="space-y-1.5 sm:space-y-2">
                                    <label htmlFor="premium-search-day" className="block text-xs font-medium text-slate-300">{t('pages.premiumSearch.filters.dayLabel')}</label>
                                    <div className="relative">
                                        <select
                                            id="premium-search-day"
                                            disabled={isLoading}
                                            value={selectedDay}
                                            onChange={(e) => {
                                                setSelectedDay(e.target.value);
                                                if (e.target.value === 'All') setLeadingCharType('Any');
                                            }}
                                            className="min-h-11 w-full appearance-none rounded-lg border border-slate-600 bg-slate-800 pl-3 pr-8 py-2.5 text-sm font-medium text-slate-100 transition-colors focus:border-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-300/20 sm:pl-4 sm:pr-9"
                                        >
                                            {dayOptions.map(day => <option key={day.value} value={day.value}>{day.label}</option>)}
                                        </select>
                                        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 sm:right-4 sm:h-4 sm:w-4" />
                                    </div>
                                </div>

                                {/* Score Filter */}
                                <div className="space-y-1.5 sm:space-y-2">
                                    <p className="text-xs font-medium text-slate-300">{t('pages.premiumSearch.filters.scoreLabel')}</p>
                                    <ScoreDropdown value={targetScore} onChange={setTargetScore} scores={uniqueScores} disabled={isLoading} />
                                </div>

                                {/* Gender Filter */}
                                <div className="space-y-1.5 sm:space-y-2">
                                    <label htmlFor="premium-search-gender" className="block text-xs font-medium text-slate-300">{t('pages.premiumSearch.filters.genderLabel')}</label>
                                    <div className="relative">
                                        <select
                                            id="premium-search-gender"
                                            disabled={isLoading}
                                            value={selectedGender}
                                            onChange={(e) => setSelectedGender(e.target.value)}
                                            className="min-h-11 w-full appearance-none rounded-lg border border-slate-600 bg-slate-800 pl-3 pr-8 py-2.5 text-sm font-medium text-slate-100 transition-colors focus:border-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-300/20 sm:pl-4 sm:pr-9"
                                        >
                                            <option value="all">{t('pages.premiumSearch.filters.genderAll')}</option>
                                            <option value="male">{t('pages.premiumSearch.filters.genderMale')}</option>
                                            <option value="female">{t('pages.premiumSearch.filters.genderFemale')}</option>
                                            <option value="neutral">{t('pages.premiumSearch.filters.genderNeutral')}</option>
                                        </select>
                                        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 sm:right-4 sm:h-4 sm:w-4" />
                                    </div>
                                </div>

                                {/* Leading Char Filter */}
                                <div className="space-y-1.5 sm:space-y-2">
                                    <p className="flex items-center justify-between text-xs font-medium text-slate-300">
                                        <span className="truncate">{t('pages.premiumSearch.leading.label')}</span>
                                        <span className="ml-1 shrink-0 text-[9px] normal-case text-amber-200/80 sm:text-[10px]">{selectedDay !== 'All' ? `(${selectedDay})` : ''}</span>
                                    </p>
                                    <div className="flex min-h-11 gap-1 rounded-lg border border-slate-600 bg-slate-800 p-1">
                                        {(['Dech', 'Si', 'Any'] as LeadingCharType[]).map((type) => {
                                            const isSelected = leadingCharType === type;
                                            const labelMap: Record<LeadingCharType, string> = { Dech: 'เดช', Si: 'ศรี', Any: 'ทั้งหมด' };
                                            return (
                                                <button
                                                    key={type}
                                                    type="button"
                                                    disabled={selectedDay === 'All' || isLoading}
                                                    onClick={() => setLeadingCharType(type as LeadingCharType)}
                                                    className={`flex-1 flex items-center justify-center rounded-lg text-[10px] sm:text-xs font-bold transition-all disabled:cursor-not-allowed ${
                                                        isSelected 
                                                            ? 'border border-amber-300 bg-amber-300 text-[#172033] disabled:border-slate-600 disabled:bg-slate-700 disabled:text-slate-400'
                                                            : 'border border-transparent text-slate-300 hover:bg-slate-700 hover:text-amber-100 disabled:text-slate-600 disabled:hover:bg-transparent'
                                                    }`}
                                                >
                                                    {labelMap[type]}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                    </section>

                    {catalogLoading ? (
                        <p role="status" className="py-8 text-center text-[#40506f]">กำลังโหลดรายชื่อพรีเมียม…</p>
                    ) : publishedCount === null ? (
                        <div role="alert" className="rounded-2xl border border-[#ddddf0] bg-white p-6 text-center text-[#1a1a3e]">
                            <p>โหลดรายชื่อได้ไม่ครบ จึงยังไม่เปิดให้ปลดล็อกและไม่มีการหักเครดิต</p>
                            <button type="button" onClick={retry} className="mt-4 min-h-11 rounded-lg bg-[#172033] px-5 font-bold text-white">
                                ลองโหลดใหม่
                            </button>
                        </div>
                    ) : availableLetters.length > 0 ? (
                        <div className="space-y-4 md:space-y-6 xl:grid xl:grid-cols-[15rem_minmax(0,1fr)] xl:items-start xl:gap-8 xl:space-y-0">
                            
                            <fieldset disabled={isLoading} className="contents">
                                <PremiumAlphabetBar
                                    availableLetters={availableLetters}
                                    selectedLetter={selectedLetter}
                                    setSelectedLetter={letter => {
                                        if (unlockInProgress.current) return;
                                        setHasPickedLetter(true);
                                        setSelectedLetter(letter);
                                    }}
                                    groupedByLetter={groupedByLetter}
                                />
                            </fieldset>

                            <div className="relative">
                                {selectedLetter ? (
                                    <div className="mb-3 flex flex-wrap items-end justify-between gap-3 border-b border-[#ddddf0] pb-3 md:mb-5 md:pb-4">
                                        <div>
                                            <p className="text-xs font-bold text-amber-700">ผลลัพธ์ที่คัดตามเงื่อนไข</p>
                                            <h2 className="mt-1 text-xl font-black text-[#1a1a3e] md:text-2xl">หมวดอักษร “{selectedLetter}”</h2>
                                        </div>
                                        <span className="rounded-full border border-[#ddddf0] bg-white px-3 py-1.5 font-mono text-xs font-bold text-[#40506f]">{groupedByLetter.get(selectedLetter)?.length ?? 0} ชื่อ</span>
                                    </div>
                                ) : null}
                                {unlockError ? <p role="alert" className={cardStyles.unlockError}>{unlockError}</p> : null}
                                {selectedLetter && (() => {
                                    const namesForLetter = groupedByLetter.get(selectedLetter) || [];
                                    const unlockedCount = unlockedCounts[selectedLetter] || 0;
                                    const isFullyUnlocked = unlockedCount > 0;
                                    const displayCount = isFullyUnlocked ? unlockedCount : PREMIUM_BATCH_SIZE;
                                    const visibleNames = namesForLetter.slice(0, displayCount);
                                    const offer = getPremiumUnlockOffer(namesForLetter, unlockedCount);
                                    const needsUnlock = !isFullyUnlocked && offer;

                                    return (
                                        <>
                                            {needsUnlock && (
                                                <div className="relative mb-3 overflow-hidden rounded-xl border border-slate-700 bg-[#172033] p-3 text-left md:mb-5 md:rounded-2xl md:p-7 md:text-center md:shadow-[0_10px_26px_rgba(15,23,42,0.16)]">
                                                    <div className="relative flex flex-col items-stretch md:items-center">
                                                        <div className="mb-4 hidden md:block">
                                                            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-400/10 sm:h-14 sm:w-14">
                                                                <Lock className="h-6 w-6 text-amber-200" />
                                                            </div>
                                                        </div>
                                                        <h3 className="mb-1 text-sm font-bold text-slate-50 md:mb-2 md:text-2xl md:font-black md:tracking-tight">
                                                            ปลดล็อกหมวดอักษร <span className="text-amber-200 md:text-4xl">&quot;{selectedLetter}&quot;</span>
                                                        </h3>
                                                        <p className="mb-2 text-xs leading-5 text-slate-300 md:mb-5 md:text-sm md:leading-6">
                                                            ดูฟรี {PREMIUM_FREE_PREVIEW_COUNT} ชื่อ · เปิดเพิ่ม {offer.additionalCount} ชื่อ รวม {offer.visibleCount} ชื่อ
                                                        </p>
                                                        <button
                                                            onClick={() => performUnlock(selectedLetter)}
                                                            disabled={isLoading}
                                                            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-amber-200 bg-amber-300 px-3 py-2 text-sm font-bold text-[#172033] transition-colors hover:bg-amber-200 disabled:opacity-70 md:rounded-xl md:px-5 md:py-3 md:font-black"
                                                        >
                                                            {isLoading ? <span className="animate-spin text-lg sm:text-xl">⏳</span> : <Lock className="w-4 h-4 sm:w-5 sm:h-5" />}
                                                            ปลดล็อกรายชื่อมงคล ({UNLOCK_PRICE} เครดิต)
                                                        </button>
                                                    </div>
                                                </div>
                                            )}

                                            <div className={cardStyles.resultsGrid}>
                                                {visibleNames.map((item, index) => (
                                                    <PremiumNameCard
                                                        key={item.name + index}
                                                        item={item}
                                                        day={resultDay}
                                                        isUnlocked={isFullyUnlocked || index < PREMIUM_FREE_PREVIEW_COUNT}
                                                        onUnlock={() => { void performUnlock(selectedLetter); }}
                                                        isUnlocking={isLoading}
                                                        unlockGroup={selectedLetter}
                                                    />
                                                ))}
                                            </div>

                                            {needsUnlock ? <div className={cardStyles.unlockPanel}>
                                                <div><h3>เปิดดูรายชื่อในชุดนี้</h3><p>หมวด “{selectedLetter}” · เปิดเพิ่ม {offer.additionalCount} ชื่อ · {UNLOCK_PRICE} เครดิต</p><p className={cardStyles.unlockNote}>ตรวจสอบเครดิตและยืนยันก่อนปลดล็อก</p>{unlockError ? <p className={cardStyles.unlockError}>{unlockError}</p> : null}</div>
                                                <button type="button" disabled={isLoading} onClick={() => { void performUnlock(selectedLetter); }}><Lock size={16} aria-hidden="true" />{isLoading ? 'กำลังดำเนินการ…' : `ปลดล็อก · ${UNLOCK_PRICE} เครดิต`}</button>
                                            </div> : null}
                                            {isFullyUnlocked && offer && (
                                                <div className="mt-8 border-t border-[#ddddf0] pt-6 text-center">
                                                    <button
                                                        onClick={() => performUnlock(selectedLetter)}
                                                        disabled={isLoading}
                                                        className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-[#172033] px-5 py-3 font-bold text-slate-100 transition-colors hover:border-amber-300 hover:text-amber-200 disabled:opacity-50"
                                                    >
                                                        {isLoading ? <span className="animate-spin">⏳</span> : <Lock size={18} className="text-emerald-700" />}
                                                        ดูเพิ่มอีก {offer.additionalCount} ชื่อ ({UNLOCK_PRICE} เครดิต)
                                                    </button>
                                                    <p className="mt-4 text-xs text-[#5a5a82] font-medium">
                                                        แสดงแล้ว <span className="text-[#1a1a3e] font-bold">{visibleNames.length}</span> จากทั้งหมด <span className="text-amber-600 font-bold">{namesForLetter.length}</span> ชื่อ
                                                    </p>
                                                </div>
                                            )}

                                            {isFullyUnlocked && !offer && (
                                                <div className="mt-8 border-t border-[#ddddf0] py-6 text-center">
                                                    <p className="flex items-center justify-center gap-2 text-sm font-medium text-[#5a5a82]">
                                                        <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                                                        แสดงครบทุกชื่อในหมวด &quot;{selectedLetter}&quot; แล้ว ({namesForLetter.length} ชื่อ)
                                                    </p>
                                                </div>
                                            )}

                                            {visibleNames.length > 0 && (activeFilterCount > 0 || hasPickedLetter) && (
                                                <ShopRecommendations
                                                    placement="premium_search"
                                                    day={resultDay}
                                                    gender={selectedGender === 'all' ? undefined : selectedGender}
                                                />
                                            )}
                                        </>
                                    );
                                })()}
                            </div>
                        </div>
                    ) : (
                        <div className="mt-8 rounded-2xl border border-[#ddddf0] bg-white p-8 text-center shadow-[0_8px_20px_rgba(15,23,42,0.06)] sm:p-12">
                            <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-xl border border-amber-200 bg-amber-50">
                                <Search size={26} className="text-amber-700" />
                            </div>
                            <h3 className="mb-3 text-2xl font-bold tracking-tight text-[#1a1a3e]">{t('pages.premiumSearch.results.emptyTitle')}</h3>
                            <p className="mb-8 text-[#5a5a82]">{t('pages.premiumSearch.results.emptyDesc')}</p>
                            <button
                                onClick={resetFilters}
                                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#172033] px-5 py-3 font-bold text-slate-100 transition-colors hover:border-amber-300 hover:text-amber-200"
                            >
                                <RotateCcw className="h-4 w-4" />
                                ล้างตัวกรองแล้วเริ่มใหม่
                            </button>
                        </div>
                    )}

                    <PremiumSEOSection allNamesLength={publishedCount} freeNamesCount={freeNamesCount} />
        </>
    );
}
