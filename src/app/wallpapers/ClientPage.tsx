'use client';

import React, { useState, Suspense, useEffect, useCallback, useRef, startTransition } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { Download, Sparkles, Lock, Palette, ImageIcon, Crown, Sun, Star, Share2, Check } from 'lucide-react';
// Replaced framer-motion with CSS transitions for better PageSpeed (saves ~35KB gzipped)
import { supabase } from '@/utils/supabase';
import { confirmedDebit, topupLabel, openTopup } from '@/services/confirmedDebit';
import { trackEvent } from '@/lib/analytics';
import { authPagePath } from '@/lib/authRedirect';
import { consumeWallpaperIntent, intentMetadata, readWallpaperIntent, saveWallpaperIntent, wallpaperReturnPath, wallpaperTrafficSource, WALLPAPER_RESUME_PARAM, type WallpaperDownloadIntent } from '@/lib/wallpaperDownloadIntent';
import { prepareWallpaperFile } from '@/lib/wallpaperFile';
import { runWallpaperDownload } from '@/lib/wallpaperDownloadFlow';
import { WallpaperTimeoutError, withWallpaperTimeout } from '@/lib/wallpaperRequest';
import dynamic from 'next/dynamic';

import { Wallpaper } from '@/types';
import HorseWallpaperCollection from './HorseWallpaperCollection';

const WallpaperDetailPanel = dynamic(() => import('./WallpaperDetailPanel'), { ssr: false });

// Load SweetAlert2 only when a paid download needs confirmation.
let swalPromise: Promise<typeof import('sweetalert2')> | null = null;
function preloadSwal() {
    if (!swalPromise) {
        swalPromise = import('sweetalert2');
    }
    return swalPromise;
}

// Queue funnel events immediately so navigation cannot discard an idle callback.
function trackIdle(event: string, data?: { metadata?: Record<string, unknown> }) {
    void trackEvent(event, data);
}

// Dynamic import for CustomWallpaperGenerator (standalone version)
const StandaloneWallpaperGenerator = dynamic(
    () => import('@/components/StandaloneWallpaperGenerator'),
    {
        ssr: false,
        loading: () => (
            <div className="min-h-[60vh] flex items-center justify-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-amber-500"></div>
            </div>
        )
    }
);

import {
    INITIAL_WALLPAPERS,
    ZODIAC_WALLPAPERS,
    DAYS,
    DAY_COLORS,
    ZODIAC_SIGNS,
    getWallpaperCost,
    buildWallpaperAlt,
    classifyTrafficSource,
    ZODIAC_IDS,
} from '@/data/wallpapers';

// Types
type CategoryType = 'day' | 'zodiac' | 'horses';
type TabType = 'collection' | 'custom';

export interface WallpaperPageProps {
    embedded?: boolean;
    initialCategory?: CategoryType;
    initialDay?: string;
    initialZodiac?: string;
    initialTab?: TabType;
}

function WallpapersContent({ initialCategory: propCategory, initialDay: propDay, initialZodiac: propZodiac, initialTab: propTab, embedded = false }: WallpaperPageProps) {
    const router = useRouter();
    const searchParams = useSearchParams();
    // Props from sub-routes take precedence, then fallback to query params for backward compat
    const initialDay = propDay || searchParams.get('day') || 'all';
    const initialTab = propTab || (searchParams.get('tab') as TabType) || 'collection';
    const initialCat = propCategory || (searchParams.get('collection') === 'horses' ? 'horses' : searchParams.get('zodiac') ? 'zodiac' : undefined);

    const [activeTab, setActiveTab] = useState<TabType>(initialTab);
    const [selectedDay, setSelectedDay] = useState(initialDay);
    const [selectedWallpaper, setSelectedWallpaper] = useState<Wallpaper | null>(null);
    const [userCredits, setUserCredits] = useState<number | null>(null);
    const [wallpapers, setWallpapers] = useState<Wallpaper[]>(INITIAL_WALLPAPERS);
    const [zodiacWallpapers, setZodiacWallpapers] = useState<Wallpaper[]>(ZODIAC_WALLPAPERS);
    const [loading, setLoading] = useState(true);
    const [selectedCategory, setSelectedCategory] = useState<CategoryType>(initialCat || 'day');
    const [selectedZodiac, setSelectedZodiac] = useState(propZodiac || searchParams.get('zodiac') || 'all');
    const [showCopied, setShowCopied] = useState(false);
    const [downloadingId, setDownloadingId] = useState<number | null>(null);
    const [downloadStep, setDownloadStep] = useState<string>('');
    const [trafficSource, setTrafficSource] = useState<string | null>(null);
    const [authStatus, setAuthStatus] = useState<'loading' | 'member' | 'guest' | 'error'>('loading');
    const [downloadError, setDownloadError] = useState('');
    const [preparedFile, setPreparedFile] = useState<{ wallpaperId: number; url: string; filename: string; metadata: Record<string, unknown> } | null>(null);
    const downloadLock = useRef(false);
    const preparedUrl = useRef<string | null>(null);
    const deliveredAttempts = useRef(new Set<string>());
    const resumedAttempt = useRef<string | null>(null);

    useEffect(() => {
        let active = true;
        const applySession = (session: { user: { is_anonymous?: boolean } } | null) => {
            if (active) setAuthStatus(session?.user && !session.user.is_anonymous ? 'member' : 'guest');
        };
        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => applySession(session));
        void withWallpaperTimeout(() => supabase.auth.getSession(), 10_000).then(({ data, error }) => {
            if (error) throw error;
            applySession(data.session);
        }).catch(() => { if (active) setAuthStatus('error'); });
        return () => { active = false; subscription.unsubscribe(); };
    }, []);

    useEffect(() => () => { if (preparedUrl.current) URL.revokeObjectURL(preparedUrl.current); }, []);

    useEffect(() => {
        setSelectedCategory(propCategory || (searchParams.get('collection') === 'horses' ? 'horses' : searchParams.get('zodiac') ? 'zodiac' : 'day'));
    }, [searchParams, propCategory]);

    // Fetch Wallpapers from Supabase
    useEffect(() => {
        const fetchWallpapers = async () => {
            try {
                const { data, error } = await withWallpaperTimeout(async signal => {
                    if (process.env.NEXT_PUBLIC_CF_PREVIEW === '1') {
                        const response = await fetch('/api/public/wallpapers', { signal });
                        if (!response.ok) throw new Error('โหลดรายการวอลเปเปอร์ไม่สำเร็จ');
                        const catalog: { data: Wallpaper[] } = await response.json();
                        return { data: catalog.data, error: null };
                    }
                    return supabase.from('wallpapers').select('*')
                        .order('id', { ascending: true }).abortSignal(signal);
                }, 10_000);

                if (error) {
                    console.error('Error fetching wallpapers:', error);
                    // use fallback
                } else if (data && data.length > 0) {
                    setWallpapers(data);
                    setZodiacWallpapers(prev => prev.map(zodiacWallpaper => {
                        const matchedWallpaper = data.find(item => item.id === zodiacWallpaper.id);
                        return matchedWallpaper ? { ...zodiacWallpaper, downloads: matchedWallpaper.downloads } : zodiacWallpaper;
                    }));
                }
            } catch (err) {
                console.error('Fetch error:', err);
            } finally {
                setLoading(false);
            }
        };

        fetchWallpapers();
    }, []);

    // Deep link to wallpaper via ID
    const wallpaperId = searchParams.get('id');
    useEffect(() => {
        if (wallpaperId && wallpapers.length > 0) {
            const wp = [...zodiacWallpapers, ...wallpapers].find(w => w.id === Number(wallpaperId));
            if (wp) setSelectedWallpaper(wp);
        }
    }, [wallpaperId, wallpapers, zodiacWallpapers]);

    useEffect(() => {
        const source = wallpaperTrafficSource(() => classifyTrafficSource(searchParams));
        setTrafficSource(source);
        if (activeTab === 'collection' && selectedCategory !== 'horses') {
            trackIdle('wallpapers.page.view', { metadata: { traffic_source: source, category: selectedCategory } });
        }
    }, [searchParams, activeTab, selectedCategory]);

    // Reusable function to fetch user credits from DB
    const fetchUserCredits = useCallback(async (): Promise<number | null> => {
        const { data: { session }, error: authError } = await supabase.auth.getSession();
        if (authError) throw authError;
        if (!session?.user || session.user.is_anonymous) { setUserCredits(null); return null; }
        const { data, error } = await supabase.from('user_profiles')
            .select('credits, welcome_credits, welcome_credits_granted_at').eq('id', session.user.id).maybeSingle();
        if (error || !data) throw new Error('ตรวจสอบเครดิตไม่สำเร็จ กรุณาลองใหม่');
        let total = data.credits ?? 0;
        if (data.welcome_credits > 0 && data.welcome_credits_granted_at
            && Date.now() < new Date(data.welcome_credits_granted_at).getTime() + 30 * 86_400_000) total += data.welcome_credits;
        setUserCredits(total);
        return total;
    }, []);

    // Fetch credits on mount
    useEffect(() => {
        void fetchUserCredits().catch(() => { setUserCredits(null); });
    }, [fetchUserCredits]);

    // Listen for force_credits_update events (from other components / tabs)
    useEffect(() => {
        const handleCreditUpdate = () => {
            void fetchUserCredits().catch(() => { setUserCredits(null); });
        };
        window.addEventListener('force_credits_update', handleCreditUpdate);
        return () => {
            window.removeEventListener('force_credits_update', handleCreditUpdate);
        };
    }, [fetchUserCredits]);

    // ESC key closes the detail panel
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setSelectedWallpaper(null);
        };
        if (selectedWallpaper) {
            document.addEventListener('keydown', handleKeyDown);
        }
        return () => {
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [selectedWallpaper]);

    const filteredWallpapers = wallpapers.filter(wp =>
        selectedDay === 'all' || wp.day === selectedDay || wp.day === 'all'
    );

    const filteredZodiacWallpapers = zodiacWallpapers.filter(wp =>
        selectedZodiac === 'all' || wp.day === selectedZodiac
    );

    // Build the shareable URL for the current filter state
    const getShareUrl = () => {
        const base = typeof window !== 'undefined' ? window.location.origin : '';
        if (activeTab === 'custom') return `${base}/wallpapers/custom`;
        if (selectedCategory === 'horses') return `${base}/wallpapers?collection=horses`;
        if (selectedCategory === 'zodiac' && selectedZodiac !== 'all') return `${base}/wallpapers/zodiac/${selectedZodiac}`;
        if (selectedCategory === 'day' && selectedDay !== 'all') return `${base}/wallpapers/day/${selectedDay}`;
        if (selectedCategory === 'zodiac') return `${base}/wallpapers/zodiac`;
        return `${base}/wallpapers`;
    };

    const handleCopyLink = async () => {
        try {
            await navigator.clipboard.writeText(getShareUrl());
            setShowCopied(true);
            setTimeout(() => setShowCopied(false), 2000);
        } catch {
            // fallback
            const textArea = document.createElement('textarea');
            textArea.value = getShareUrl();
            document.body.appendChild(textArea);
            textArea.select();
            document.execCommand('copy');
            document.body.removeChild(textArea);
            setShowCopied(true);
            setTimeout(() => setShowCopied(false), 2000);
        }
    };

    // Navigate to sub-route when category buttons are pressed
    const navigateDay = useCallback((day: string) => {
        startTransition(() => {
            setSelectedDay(day);
            if (day === 'all') {
                router.push('/wallpapers', { scroll: false });
            } else {
                router.push(`/wallpapers/day/${day}`, { scroll: false });
            }
        });
    }, [router]);
    const navigateZodiac = useCallback((sign: string) => {
        startTransition(() => {
            setSelectedZodiac(sign);
            if (sign === 'all') {
                router.push('/wallpapers', { scroll: false });
            } else {
                router.push(`/wallpapers/zodiac/${sign}`, { scroll: false });
            }
        });
    }, [router]);
    const navigateCategory = useCallback((cat: CategoryType) => {
        startTransition(() => {
            setSelectedCategory(cat);
            if (cat === 'zodiac') {
                router.push('/wallpapers/zodiac', { scroll: false });
            } else if (cat === 'horses') {
                router.push('/wallpapers?collection=horses', { scroll: false });
            } else {
                router.push('/wallpapers', { scroll: false });
            }
        });
    }, [router]);
    const navigateTab = useCallback((tab: TabType) => {
        startTransition(() => {
            setActiveTab(tab);
            if (tab === 'custom') {
                router.push('/wallpapers/custom', { scroll: false });
            } else {
                router.push('/wallpapers', { scroll: false });
            }
        });
    }, [router]);

    const updateLocalDownloads = useCallback((wallpaper: Wallpaper, newCount?: number) => {
        const updater = (item: Wallpaper) =>
            item.id === wallpaper.id
                ? { ...item, downloads: newCount ?? item.downloads + 1 }
                : item;

        if (ZODIAC_IDS.has(wallpaper.id)) {
            setZodiacWallpapers(prev => prev.map(updater));
        } else {
            setWallpapers(prev => prev.map(updater));
        }

        // Also sync modal state
        setSelectedWallpaper(prev =>
            prev && prev.id === wallpaper.id
                ? { ...prev, downloads: newCount ?? prev.downloads + 1 }
                : prev
        );
    }, []);

    const handleDownload = useCallback(async (wallpaper: Wallpaper, resumed?: WallpaperDownloadIntent) => {
        if (downloadLock.current) return;
        downloadLock.current = true;
        setDownloadingId(wallpaper.id);
        setDownloadError('');
        setDownloadStep('กำลังตรวจสอบสมาชิก...');
        const attemptId = resumed?.attemptId ?? crypto.randomUUID();
        const intent: WallpaperDownloadIntent = resumed ?? {
            attemptId, wallpaperId: wallpaper.id, wallpaperName: wallpaper.name.slice(0, 200), premium: wallpaper.premium,
            returnPath: wallpaperReturnPath(window.location.pathname, window.location.search, wallpaper.id, attemptId),
            trafficSource: trafficSource ?? wallpaperTrafficSource(() => classifyTrafficSource(searchParams)), createdAt: Date.now(),
        };
        // Use the current catalog for pricing; saved intents are navigation context only.
        const metadata = { ...intentMetadata(intent), premium: wallpaper.premium };
        if (!resumed) trackIdle('wallpapers.detail.download_click', { metadata });
        try {
            const { data: { session }, error } = await withWallpaperTimeout(() => supabase.auth.getSession(), 10_000);
            if (error) throw new Error('ตรวจสอบสมาชิกไม่สำเร็จ กรุณาลองใหม่');
            if (!session?.user || session.user.is_anonymous) {
                setAuthStatus('guest');
                trackIdle('wallpapers.download.auth_gate', { metadata });
                saveWallpaperIntent(intent);
                trackIdle('wallpapers.download.login_click', { metadata });
                router.push(authPagePath('/login', intent.returnPath));
                return;
            }
            setAuthStatus('member');
            if (resumed) trackIdle('wallpapers.download.resume', { metadata });
            let confirmedBalance: number | null = null;
            const confirmPremium = async () => {
                const Swal = (await preloadSwal()).default;
                const cost = getWallpaperCost(wallpaper);
                const balance = await withWallpaperTimeout(() => fetchUserCredits(), 10_000);
                if (balance === null) throw new Error('ตรวจสอบเครดิตไม่สำเร็จ กรุณาลองใหม่');
                if (balance < cost) {
                    const result = await Swal.fire({ title: 'เครดิตไม่เพียงพอ', text: `ภาพนี้ใช้ ${cost} เครดิต (คุณมี ${balance})`,
                        icon: 'info', showCancelButton: true, confirmButtonText: topupLabel, cancelButtonText: 'กลับไปเลือกภาพ',
                        confirmButtonColor: '#c9933a', background: '#0f172a', color: '#f8fafc' });
                    if (result.isConfirmed) openTopup(router);
                    return false;
                }
                const result = await Swal.fire({ title: 'ยืนยันการดาวน์โหลด', text: `ใช้ ${cost} เครดิตเพื่อดาวน์โหลดภาพนี้?`,
                    icon: 'question', showCancelButton: true, confirmButtonText: `ยืนยัน (${cost} เครดิต)`, cancelButtonText: 'ยกเลิก',
                    confirmButtonColor: '#c9933a', background: '#0f172a', color: '#f8fafc' });
                if (result.isConfirmed) confirmedBalance = balance;
                return result.isConfirmed;
            };
            await runWallpaperDownload({
                premium: wallpaper.premium,
                confirm: confirmPremium,
                prepare: async () => {
                    trackIdle('wallpapers.download.start', { metadata });
                    setDownloadStep('กำลังเตรียมไฟล์ภาพ...');
                    return prepareWallpaperFile(wallpaper.image);
                },
                debit: async () => {
                    setDownloadStep('กำลังยืนยันเครดิต...');
                    if (confirmedBalance === null) throw new Error('กรุณายืนยันรายการใหม่');
                    const { error } = await confirmedDebit('wallpaper', session.user.id, getWallpaperCost(wallpaper), confirmedBalance, { wallpaperId: wallpaper.id });
                    if (error) throw new Error(error.message);
                    window.dispatchEvent(new Event('force_credits_update'));
                },
                deliver: ({ blob, format }) => {
                    const url = URL.createObjectURL(blob);
                    if (preparedUrl.current) URL.revokeObjectURL(preparedUrl.current);
                    preparedUrl.current = url;
                    const filename = `namemongkol-${wallpaper.id}-${Date.now()}.${format === 'png' ? 'png' : 'webp'}`;
                    const fileMetadata = { ...metadata, format };
                    setPreparedFile({ wallpaperId: wallpaper.id, url, filename, metadata: fileMetadata });
                    setSelectedWallpaper(wallpaper);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = filename;
                    document.body.appendChild(link);
                    try { link.click(); } finally { link.remove(); }
                    deliveredAttempts.current.add(attemptId);
                    trackIdle('wallpapers.download.success', { metadata: fileMetadata });
                    // Counting is best effort and must not delay file delivery.
                    if (process.env.NEXT_PUBLIC_CF_PREVIEW === '1') {
                        // The Worker counts paid downloads. Free files only update the local view.
                        updateLocalDownloads(wallpaper);
                        return;
                    }
                    void withWallpaperTimeout(() => supabase.rpc('increment_wallpaper_downloads', { wallpaper_id: wallpaper.id }), 10_000)
                        .then(({ data, error }) => {
                            if (error) throw error;
                            const row = Array.isArray(data) ? data[0] : data;
                            if (row?.success === false) throw new Error('Download counter unavailable');
                            updateLocalDownloads(wallpaper, row?.new_downloads);
                        }).catch(() => { trackIdle('wallpapers.download.count_increment_failed', { metadata }); });
                },
            });
        } catch (error) {
            setDownloadError(error instanceof WallpaperTimeoutError ? 'ตรวจสอบหรือเตรียมไฟล์นานกว่าปกติ กรุณาลองใหม่'
                : error instanceof Error ? error.message : 'ดาวน์โหลดขัดข้อง กรุณาลองใหม่');
            trackIdle('wallpapers.download.error', { metadata });
        } finally {
            downloadLock.current = false;
            setDownloadingId(null);
            setDownloadStep('');
        }
    }, [router, trafficSource, searchParams, fetchUserCredits, updateLocalDownloads]);

    useEffect(() => {
        const attemptId = searchParams.get(WALLPAPER_RESUME_PARAM);
        if (!attemptId || loading || authStatus === 'loading' || authStatus === 'error' || resumedAttempt.current === attemptId) return;
        const intent = readWallpaperIntent();
        const clean = () => {
            const params = new URLSearchParams(searchParams);
            params.delete(WALLPAPER_RESUME_PARAM);
            router.replace(`${window.location.pathname}${params.size ? `?${params}` : ''}`, { scroll: false });
        };
        if (!intent || intent.attemptId !== attemptId || intent.wallpaperId !== Number(searchParams.get('id'))
            || intent.returnPath !== `${window.location.pathname}${window.location.search}`) { clean(); return; }
        if (authStatus !== 'member' || downloadLock.current) return;
        const wallpaper = [...zodiacWallpapers, ...wallpapers].find(item => item.id === intent.wallpaperId);
        if (!wallpaper) { clean(); return; }
        const consumed = consumeWallpaperIntent(attemptId);
        if (!consumed) { clean(); return; }
        resumedAttempt.current = attemptId;
        setSelectedWallpaper(wallpaper);
        trackIdle('wallpapers.download.auth_return', { metadata: intentMetadata(consumed) });
        clean();
        void handleDownload(wallpaper, consumed);
    }, [searchParams, loading, authStatus, wallpapers, zodiacWallpapers, router, handleDownload]);

    const replayPreparedFile = () => {
        if (!preparedFile) return;
        trackIdle('wallpapers.download.manual_retry', { metadata: preparedFile.metadata });
        const attemptId = String(preparedFile.metadata.download_attempt_id);
        if (!deliveredAttempts.current.has(attemptId)) {
            deliveredAttempts.current.add(attemptId);
            trackIdle('wallpapers.download.success', { metadata: preparedFile.metadata });
        }
    };

    return (
        <div className={`site-grid-surface min-h-screen w-full max-w-[1400px] mx-auto px-3 pb-36 text-slate-800 sm:px-4 md:pb-28 ${embedded ? 'pt-2' : 'pt-7 md:pt-32'}`}>
            <div className="mx-auto max-w-7xl space-y-4 md:space-y-8">

                {downloadError && !selectedWallpaper && <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800">{downloadError}</p>}
                {/* Header */}
                <div className="flex flex-col gap-2.5 md:gap-4">
                    {!embedded && <div>
                        <h1 className="mb-1.5 text-[1.65rem] font-bold leading-tight text-[#1a1a3e] sm:text-3xl md:mb-2 md:text-5xl">
                            วอลเปเปอร์มงคลตามวันเกิด และม้า 8 ตัว
                        </h1>
                        <p className="max-w-[70ch] text-sm leading-relaxed text-[#5a5a82] md:text-base">
                            เลือกภาพตามวันเกิด ราศี หรือภาพม้าแปดตัว ดูตัวอย่างได้ฟรี ภาพฟรีดาวน์โหลดได้หลังเข้าสู่ระบบ ส่วนภาพพิเศษยืนยันเครดิตก่อนทุกครั้ง
                        </p>
                    </div>}

                    {/* Main Tabs + Share */}
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center md:gap-3">
                        <div className="flex w-full sm:w-fit bg-[#0f172a] p-1 rounded-xl md:p-1.5 md:rounded-2xl border border-[#1e293b] shadow-md">
                            <button
                                onClick={() => navigateTab('collection')}
                                className={`flex-1 sm:flex-none px-2.5 sm:px-6 py-2.5 sm:py-3 rounded-lg md:rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all flex items-center justify-center gap-1.5 sm:gap-2 ${activeTab === 'collection'
                                    ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/20'
                                    : 'text-slate-300 hover:text-amber-400 hover:bg-[#1e293b]'
                                    }`}
                            >
                                <ImageIcon className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                                <span className="truncate">คอลเลกชันมงคล</span>
                            </button>
                            <button
                                onClick={() => navigateTab('custom')}
                                className={`flex-1 sm:flex-none px-2.5 sm:px-6 py-2.5 sm:py-3 rounded-lg md:rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all flex items-center justify-center gap-1.5 sm:gap-2 ${activeTab === 'custom'
                                    ? 'bg-purple-600 text-white shadow-lg shadow-purple-500/20'
                                    : 'text-slate-300 hover:text-amber-400 hover:bg-[#1e293b]'
                                    }`}
                            >
                                <Palette className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                                <span className="truncate">สร้างวอลเปเปอร์ส่วนตัว</span>
                                <Crown className="w-3 h-3 sm:w-[14px] sm:h-[14px] text-amber-400 flex-shrink-0" />
                            </button>
                        </div>
                        {/* Share / Copy Link */}
                        <button
                            onClick={handleCopyLink}
                            className="flex min-h-10 items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-[#0f172a] border border-[#1e293b] text-slate-300 hover:bg-[#1e293b] hover:text-amber-400 hover:border-amber-500/30 transition-all w-full sm:w-auto shadow-sm"
                        >
                            {showCopied ? <Check size={16} className="text-emerald-400" /> : <Share2 size={16} />}
                            {showCopied ? 'คัดลอกแล้ว!' : 'แชร์ลิงก์หมวดนี้'}
                        </button>
                    </div>
                </div>

                {activeTab === 'collection' && selectedCategory !== 'horses' && (
                    <button type="button" onClick={() => navigateCategory('horses')} className="flex min-h-16 w-full flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-left text-[#1a1a3e] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-600">
                        <span><strong className="block text-base">อาชามงคล 8 ตัว</strong><span className="text-sm text-[#5a5a82]">4 ภาพใหม่ สำหรับมือถือและคอมพิวเตอร์</span></span>
                        <span className="text-sm font-semibold text-amber-800">ดูคอลเลกชัน · 15 เครดิตต่อดาวน์โหลด →</span>
                    </button>
                )}

                <div className="relative">
                    {activeTab === 'collection' ? (
                        <div
                            key="collection"
                            className="space-y-4 md:space-y-6 animate-fade-in-up"
                        >
                            {/* Category Selector */}
                            <div className="sticky top-[100px] z-30 -mx-3 space-y-2 border-y border-slate-200 bg-[#f8f8fc]/92 px-3 py-2 backdrop-blur-xl md:static md:mx-0 md:space-y-4 md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
                                <div className="grid grid-cols-2 gap-2 sm:flex">
                                    <button
                                        onClick={() => navigateCategory('day')}
                                        className={`flex min-h-11 items-center justify-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl text-sm font-bold transition-all shadow-sm ${
                                            selectedCategory === 'day'
                                                ? 'bg-[#0f172a] text-amber-400 border border-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.25)]'
                                                : 'bg-[#0f172a] text-slate-300 border border-[#1e293b] hover:text-amber-400 hover:bg-[#1e293b] hover:border-amber-500/30'
                                        }`}
                                    >
                                        <Sun size={16} />
                                        วันเกิด
                                    </button>
                                    <button
                                        onClick={() => navigateCategory('zodiac')}
                                        className={`flex min-h-11 items-center justify-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl text-sm font-bold transition-all shadow-sm ${
                                            selectedCategory === 'zodiac'
                                                ? 'bg-[#0f172a] text-purple-400 border border-purple-400 shadow-[0_0_8px_rgba(168,85,247,0.25)]'
                                                : 'bg-[#0f172a] text-slate-300 border border-[#1e293b] hover:text-amber-400 hover:bg-[#1e293b] hover:border-amber-500/30'
                                        }`}
                                    >
                                        <Star size={16} />
                                        ราศี
                                    </button>
                                    <button type="button" onClick={() => navigateCategory('horses')} aria-pressed={selectedCategory === 'horses'} className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-bold ${selectedCategory === 'horses' ? 'border-amber-400 bg-[#0f172a] text-amber-400' : 'border-[#1e293b] bg-[#0f172a] text-slate-300 hover:text-amber-400'}`}>
                                        <ImageIcon size={16} />ม้า 8 ตัว
                                    </button>
                                    <Link href="/wallpapers/intent/finance" className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#1e293b] bg-[#0f172a] px-3 py-2.5 text-sm font-bold text-slate-300 hover:text-amber-400"><Sparkles size={16} />การเงิน</Link>
                                </div>
                                {/* Day Filter - show when 'day' category is selected */}
                                {selectedCategory === 'day' && (
                                    <div className="relative">
                                        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-5 rounded-l-xl bg-gradient-to-r from-[#f8f8fc] to-transparent md:hidden" />
                                        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 rounded-r-xl bg-gradient-to-l from-[#f8f8fc] to-transparent md:hidden" />
                                        <div className="flex w-full max-w-full overflow-x-auto no-scrollbar rounded-xl border border-[#1e293b] bg-[#0f172a] p-1.5 pr-4 shadow-sm">
                                            {DAYS.map((d) => (
                                                <button
                                                    key={d.value}
                                                    onClick={() => navigateDay(d.value)}
                                                    className={`flex min-h-10 items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all ${selectedDay === d.value
                                                        ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/20'
                                                        : 'text-slate-300 hover:text-amber-400 hover:bg-[#1e293b]'
                                                        }`}
                                                >
                                                    <span className={`w-2 h-2 rounded-full flex-shrink-0 ${DAY_COLORS[d.value] ?? 'bg-slate-500'}`} />
                                                    {d.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {/* Zodiac Filter - show when 'zodiac' category is selected */}
                                {selectedCategory === 'zodiac' && (
                                    <div className="relative">
                                        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-5 rounded-l-xl bg-gradient-to-r from-[#f8f8fc] to-transparent md:hidden" />
                                        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 rounded-r-xl bg-gradient-to-l from-[#f8f8fc] to-transparent md:hidden" />
                                        <div className="flex w-full max-w-full overflow-x-auto no-scrollbar rounded-xl border border-[#1e293b] bg-[#0f172a] p-1.5 pr-4 shadow-sm">
                                            {ZODIAC_SIGNS.map((z) => (
                                                <button
                                                    key={z.value}
                                                    onClick={() => navigateZodiac(z.value)}
                                                    className={`flex min-h-10 items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all ${selectedZodiac === z.value
                                                        ? 'bg-purple-600 text-white shadow-lg shadow-purple-500/20'
                                                        : 'text-slate-300 hover:text-amber-400 hover:bg-[#1e293b]'
                                                        }`}
                                                >
                                                    <span className="text-base">{z.emoji}</span>
                                                    {z.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {selectedCategory === 'horses' ? <HorseWallpaperCollection /> : <>
                            {/* Grid */}
                            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 gap-3 md:gap-4">
                                {(selectedCategory === 'day' ? filteredWallpapers : filteredZodiacWallpapers).map((wp, idx) => {
                                    // Featured card: first card shown when "ทั้งหมด" is selected and is the top-download special card
                                    const isFeatured =
                                        idx === 0 &&
                                        ((selectedCategory === 'day' && selectedDay === 'all' && wp.day === 'all') ||
                                         (selectedCategory === 'zodiac' && selectedZodiac === 'all'));
                                    return (
                                    <div
                                        key={wp.id}
                                        className={`group relative rounded-2xl overflow-hidden bg-[#0f172a] border border-[#1e293b] hover:border-amber-500/50 transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-1 shadow-xl hover:shadow-[0_10px_40px_-10px_rgba(251,191,36,0.3)] cursor-pointer will-change-transform ${isFeatured ? 'col-span-2 aspect-[4/5] md:aspect-[9/16] lg:row-span-2 lg:min-h-[420px] lg:aspect-auto' : 'aspect-[9/16]'}`}
                                        onClick={() => {
                                            setSelectedWallpaper(wp);
                                            trackIdle('wallpapers.card.open_detail', {
                                                metadata: {
                                                    wallpaper_id: wp.id,
                                                    premium: wp.premium,
                                                    category: selectedCategory,
                                                    day_filter: selectedDay,
                                                    zodiac_filter: selectedZodiac,
                                                    traffic_source: trafficSource,
                                                },
                                            });
                                        }}
                                    >
                                        <Image
                                            src={wp.image}
                                            alt={buildWallpaperAlt(wp)}
                                            fill
                                            sizes={isFeatured ? "(max-width: 640px) 100vw, (max-width: 1024px) 66vw, 38vw" : "(max-width: 640px) 50vw, (max-width: 1024px) 33vw, (max-width: 1280px) 20vw, 15vw"}
                                            className="object-cover transition-transform duration-500 will-change-transform group-hover:scale-105"
                                            priority={!embedded && idx < 4}
                                            loading={!embedded && idx < 4 ? 'eager' : 'lazy'}
                                            fetchPriority={idx === 0 ? 'high' : 'auto'}
                                            quality={50}
                                        />

                                        {/* Overlay */}
                                        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent opacity-80" />

                                        {/* Direct CTA */}
                                        <button
                                            type="button"
                                            onClick={(event) => {
                                                event.stopPropagation();
                                                handleDownload(wp);
                                            }}
                                            disabled={downloadingId !== null || authStatus === 'loading'}
                                            className={`absolute left-2 top-2 z-20 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold shadow-lg transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-70 ${
                                                wp.premium
                                                    ? 'bg-amber-500 text-black shadow-amber-500/20 hover:bg-amber-400'
                                                    : 'bg-white text-slate-950 shadow-white/10 hover:bg-slate-100'
                                            }`}
                                            aria-label={wp.premium ? `แลก ${getWallpaperCost(wp)} เครดิต` : authStatus === 'member' ? 'ดาวน์โหลดฟรี' : 'เข้าสู่ระบบเพื่อดาวน์โหลดฟรี'}
                                        >
                                            <Download size={11} />
                                            <span className="hidden min-[390px]:inline">
                                                {downloadingId === wp.id
                                                    ? 'กำลังโหลด'
                                                    : wp.premium
                                                        ? `${getWallpaperCost(wp)} เครดิต`
                                                        : authStatus === 'member' ? 'ดาวน์โหลดฟรี' : 'เข้าสู่ระบบโหลดฟรี'}
                                            </span>
                                        </button>

                                        {/* Badges */}
                                        <div className="absolute top-2 right-2 flex flex-col items-end gap-1">
                                            {wp.premium && (
                                                <span className="bg-amber-500 text-black text-[10px] font-bold px-2 py-0.5 rounded-full shadow-lg flex items-center gap-1">
                                                    <Lock size={8} /> {getWallpaperCost(wp)} เครดิต
                                                </span>
                                            )}
                                            <span className={`${isFeatured ? 'flex' : 'hidden sm:flex'} bg-black/60 text-white/80 text-[10px] font-medium px-2 py-1 rounded-full items-center gap-1`}>
                                                <Download size={8} /> {wp.downloads.toLocaleString()}
                                            </span>
                                        </div>

                                        {/* Content */}
                                        <div className="absolute bottom-0 left-0 w-full p-2.5 md:p-3">
                                            {isFeatured && (
                                                <span className="mb-2 inline-flex rounded-full bg-amber-500/90 px-2.5 py-1 text-[10px] font-black text-black shadow-lg shadow-amber-500/20">
                                                    ยอดนิยม
                                                </span>
                                            )}
                                            <h3 className={`text-white font-bold line-clamp-1 mb-1 ${isFeatured ? 'text-base md:text-lg' : 'text-sm'}`}>{wp.name}</h3>
                                            {isFeatured && wp.description && (
                                                <p className="text-slate-300 text-xs md:text-sm line-clamp-2 mb-2 leading-relaxed">{wp.description.slice(0, 96)}…</p>
                                            )}
                                            <div className={`${isFeatured ? 'flex' : 'hidden sm:flex'} flex-wrap gap-1`}>
                                                {wp.tags.slice(0, isFeatured ? 3 : 2).map(t => (
                                                    <span key={t} className="text-[9px] text-slate-300 bg-white/10 px-1.5 py-0.5 rounded-md">
                                                        #{t}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                    );
                                })}
                            </div>

                            {/* Empty state */}
                            {!loading && (selectedCategory === 'day' ? filteredWallpapers : filteredZodiacWallpapers).length === 0 && (
                                <div className="flex flex-col items-center justify-center py-20 text-center gap-3">
                                    <ImageIcon size={36} className="text-slate-700" />
                                    <p className="text-slate-500 text-sm">ยังไม่มีวอลเปเปอร์ในหมวดนี้</p>
                                </div>
                            )}
                            </>}
                        </div>
                    ) : (
                        <div
                            key="custom"
                            className="animate-fade-in-up"
                        >
                            <StandaloneWallpaperGenerator />
                        </div>
                    )}
                </div>

                {/* Slide-in Detail Panel - right side */}
                {activeTab === 'collection' && selectedWallpaper && (
                    <WallpaperDetailPanel
                        selectedWallpaper={selectedWallpaper}
                        userCredits={userCredits}
                        isMember={authStatus === 'member'}
                        authLoading={authStatus === 'loading'}
                        downloadError={downloadError}
                        preparedFile={authStatus === 'member' && preparedFile?.wallpaperId === selectedWallpaper.id ? preparedFile : null}
                        onReplay={replayPreparedFile}
                        downloadingId={downloadingId}
                        downloadStep={downloadStep}
                        onClose={() => {
                            setSelectedWallpaper(null);
                            if (searchParams.has('id')) {
                                const params = new URLSearchParams(searchParams);
                                params.delete('id');
                                params.delete(WALLPAPER_RESUME_PARAM);
                                router.replace(`${window.location.pathname}${params.size ? `?${params}` : ''}`, { scroll: false });
                            }
                        }}
                        onDownload={handleDownload}
                    />
                )}
            </div>
        </div>
    );
}

export default function WallpapersPage(props: WallpaperPageProps = {}) {
    return (
        <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-amber-500"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-amber-500"></div></div>}>
            <WallpapersContent {...props} />
        </Suspense>
    );
}
