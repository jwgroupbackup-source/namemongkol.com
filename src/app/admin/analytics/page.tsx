'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
    BarChart3,
    MousePointerClick,
    Users,
    Globe,
    RefreshCw,
    TrendingUp,
} from 'lucide-react';
import { supabase } from '@/utils/supabase';
import type { buildWallpaperFunnel, buildWallpaperTrend } from '@/lib/wallpaperFunnel';
import { ShopClicksPanel } from './ShopClicksPanel';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface Summary {
    totalEvents: number;
    uniqueUsers: number;
    uniqueSessions: number;
    topPage: string;
}

interface TopButton {
    button_key: string;
    page_path: string;
    clicks: number;
    unique_users: number;
}

interface DailyTrend {
    date: string;
    clicks: number;
    unique_users: number;
}

type WallpaperFunnel = ReturnType<typeof buildWallpaperFunnel>;
type WallpaperDailyTrendPoint = ReturnType<typeof buildWallpaperTrend>[number];

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export default function AdminAnalyticsPage() {
    const requestSequence = useRef(0);
    const [analyticsError, setAnalyticsError] = useState('');
    const [days, setDays] = useState(7);
    const [shopRefresh, setShopRefresh] = useState(0);
    const [loading, setLoading] = useState(true);
    const [summary, setSummary] = useState<Summary | null>(null);
    const [topButtons, setTopButtons] = useState<TopButton[]>([]);
    const [dailyTrend, setDailyTrend] = useState<DailyTrend[]>([]);
    const [funnelSource, setFunnelSource] = useState<'all' | 'google_organic'>('google_organic');
    const [wallpaperFunnel, setWallpaperFunnel] = useState<WallpaperFunnel | null>(null);
    const [wallpaperFunnelPrev, setWallpaperFunnelPrev] = useState<WallpaperFunnel | null>(null);
    const [wallpaperDailyTrend, setWallpaperDailyTrend] = useState<WallpaperDailyTrendPoint[]>([]);

    const fetchData = useCallback(async () => {
        const sequence = ++requestSequence.current;
        setLoading(true);
        setAnalyticsError('');
        try {
            const { data: { session } } = await supabase.auth.getSession();
            const headers = { Authorization: `Bearer ${session?.access_token || ''}` };
            const base = `/api/admin/analytics`;

            const [sumRes, btnRes, trendRes, funnelRes, funnelPrevRes, wallpaperDailyRes] = await Promise.all([
                fetch(`${base}?type=summary&days=${days}`, { headers }),
                fetch(`${base}?type=top-buttons&days=${days}&limit=20`, { headers }),
                fetch(`${base}?type=daily-trend&days=${days}`, { headers }),
                fetch(`${base}?type=wallpaper-funnel&days=${days}&source=${funnelSource}&offsetDays=0`, { headers }),
                fetch(`${base}?type=wallpaper-funnel&days=${days}&source=${funnelSource}&offsetDays=${days}`, { headers }),
                fetch(`${base}?type=wallpaper-daily-trend&days=${days}&source=${funnelSource}`, { headers }),
            ]);

            const [sumJson, btnJson, trendJson, funnelJson, funnelPrevJson, wallpaperDailyJson] = await Promise.all(
                [sumRes, btnRes, trendRes, funnelRes, funnelPrevRes, wallpaperDailyRes].map(async response => {
                    if (!response.ok) throw new Error('โหลดข้อมูล Analytics ไม่สำเร็จ กรุณาลองใหม่');
                    const result = await response.json();
                    if (!result.success) throw new Error('โหลดข้อมูล Analytics ไม่สำเร็จ กรุณาลองใหม่');
                    return result;
                }),
            );
            if (sequence !== requestSequence.current) return;

            if (sumJson.success) setSummary(sumJson.data);
            if (btnJson.success) setTopButtons(btnJson.data);
            if (trendJson.success) setDailyTrend(trendJson.data);
            if (funnelJson.success) setWallpaperFunnel(funnelJson.data);
            if (funnelPrevJson.success) setWallpaperFunnelPrev(funnelPrevJson.data);
            if (wallpaperDailyJson.success) setWallpaperDailyTrend(wallpaperDailyJson.data.trend ?? []);
        } catch (err) {
            if (sequence !== requestSequence.current) return;
            console.error('Failed to load analytics', err);
            setAnalyticsError('โหลดข้อมูล Analytics ไม่สำเร็จ กดรีเฟรชเพื่อลองใหม่');
            setWallpaperFunnel(null);
            setWallpaperFunnelPrev(null);
            setWallpaperDailyTrend([]);
            setSummary(null);
            setTopButtons([]);
            setDailyTrend([]);
        } finally {
            if (sequence === requestSequence.current) setLoading(false);
        }
    }, [days, funnelSource]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    // Max clicks for bar chart scaling
    const maxClicks = Math.max(...dailyTrend.map((d) => d.clicks), 1);

    const summaryCards = summary
        ? [
              {
                  title: 'คลิกทั้งหมด',
                  value: summary.totalEvents.toLocaleString(),
                  icon: MousePointerClick,
                  color: 'text-blue-400',
                  bg: 'bg-blue-400/10',
                  desc: 'Total Events',
              },
              {
                  title: 'ผู้ใช้ (Unique)',
                  value: summary.uniqueUsers.toLocaleString(),
                  icon: Users,
                  color: 'text-emerald-400',
                  bg: 'bg-emerald-400/10',
                  desc: 'Logged-in Users',
              },
              {
                  title: 'Sessions',
                  value: summary.uniqueSessions.toLocaleString(),
                  icon: Globe,
                  color: 'text-amber-400',
                  bg: 'bg-amber-400/10',
                  desc: 'Unique Sessions',
              },
              {
                  title: 'หน้ายอดนิยม',
                  value: summary.topPage,
                  icon: TrendingUp,
                  color: 'text-purple-400',
                  bg: 'bg-purple-400/10',
                  desc: 'Top Page',
              },
          ]
        : [];

    const currentSuccessRate = wallpaperFunnel?.stages.find((s) => s.key === 'wallpapers.download.success')?.rateFromView ?? 0;
    const previousSuccessRate = wallpaperFunnelPrev?.stages.find((s) => s.key === 'wallpapers.download.success')?.rateFromView ?? 0;
    const successRateDelta = currentSuccessRate - previousSuccessRate;
    const authGateRate = wallpaperFunnel?.authGateRateFromClick ?? 0;
    const hasCurrentData = (wallpaperFunnel?.sampleSize ?? 0) > 0;
    const hasComparison = hasCurrentData && (wallpaperFunnelPrev?.sampleSize ?? 0) > 0
        && wallpaperFunnel?.legacyEventCount === 0 && wallpaperFunnelPrev?.legacyEventCount === 0;
    const latestRolling7Rate = wallpaperDailyTrend.at(-1)?.rolling7SuccessRateFromView ?? 0;

    const measurementMessage = analyticsError || (!hasCurrentData
        ? 'กำลังเก็บข้อมูล Funnel v2 ไม่ใช้ข้อมูลเดิมที่สุ่มเก็บมาคำนวณร่วมกัน'
        : 'ดาวน์โหลดสำหรับสมาชิก: ดูการกลับมาและดาวน์โหลดต่อหลังล็อกอิน');

    const exportFunnelCsv = () => {
        if (!wallpaperFunnel) return;

        const rows: string[][] = [];
        rows.push(['section', 'metric', 'value']);
        rows.push(['meta', 'source', wallpaperFunnel.source]);
        rows.push(['meta', 'window_days', String(days)]);
        rows.push(['meta', 'sample_sessions', String(wallpaperFunnel.sampleSize)]);
        rows.push(['meta', 'click_sessions', String(wallpaperFunnel.clickSessions ?? 0)]);
        rows.push(['meta', 'auth_gate_rate_from_click_pct', authGateRate.toFixed(2)]);
        rows.push(['meta', 'tracking_version', '2']);
        rows.push(['meta', 'daily_attribution', 'view_before_click; outcomes_until_report_end']);
        rows.push(['meta', 'legacy_events_excluded', String(wallpaperFunnel.legacyEventCount)]);
        rows.push(['meta', 'gated_attempts', String(wallpaperFunnel.gatedAttempts)]);
        rows.push(['meta', 'auth_return_attempts', String(wallpaperFunnel.authReturnAttempts)]);
        rows.push(['meta', 'gated_success_attempts', String(wallpaperFunnel.gatedSuccessAttempts)]);
        rows.push(['meta', 'auth_return_rate_pct', wallpaperFunnel.gatedAttempts ? wallpaperFunnel.authReturnRate.toFixed(2) : '']);
        rows.push(['meta', 'gated_recovery_rate_pct', wallpaperFunnel.gatedAttempts ? wallpaperFunnel.gatedRecoveryRate.toFixed(2) : '']);
        rows.push(['meta', 'success_rate_current_pct', hasCurrentData ? currentSuccessRate.toFixed(2) : '']);
        rows.push(['meta', 'success_rate_previous_pct', hasComparison ? previousSuccessRate.toFixed(2) : '']);
        rows.push(['meta', 'success_rate_delta_pp', hasComparison ? successRateDelta.toFixed(2) : '']);

        rows.push(['', '', '']);
        rows.push(['funnel', 'stage_key', 'stage_label', 'events', 'sessions', 'rate_from_view_pct', 'rate_from_reference_pct', 'reference_stage']);
        wallpaperFunnel.stages.forEach((stage) => {
            rows.push([
                'funnel',
                stage.key,
                stage.label,
                String(stage.events),
                String(stage.uniqueSessions),
                stage.rateFromView.toFixed(2),
                stage.rateFromPrev.toFixed(2),
                stage.referenceLabel,
            ]);
        });

        if (wallpaperFunnel.breakdown) {
            rows.push(['', '', '']);
            rows.push(['breakdown', 'segment', 'download_click', 'auth_gate', 'auth_return', 'download_start', 'download_success', 'success_rate_from_click_pct']);
            rows.push([
                'breakdown',
                'premium',
                String(wallpaperFunnel.breakdown.premium.downloadClick),
                String(wallpaperFunnel.breakdown.premium.authGate),
                String(wallpaperFunnel.breakdown.premium.authReturn),
                String(wallpaperFunnel.breakdown.premium.downloadStart),
                String(wallpaperFunnel.breakdown.premium.downloadSuccess),
                wallpaperFunnel.breakdown.premium.successRateFromClick.toFixed(2),
            ]);
            rows.push([
                'breakdown',
                'non_premium',
                String(wallpaperFunnel.breakdown.nonPremium.downloadClick),
                String(wallpaperFunnel.breakdown.nonPremium.authGate),
                String(wallpaperFunnel.breakdown.nonPremium.authReturn),
                String(wallpaperFunnel.breakdown.nonPremium.downloadStart),
                String(wallpaperFunnel.breakdown.nonPremium.downloadSuccess),
                wallpaperFunnel.breakdown.nonPremium.successRateFromClick.toFixed(2),
            ]);
        }

        rows.push(['daily', 'date_bangkok', 'view_sessions', 'success_sessions', 'success_rate_pct', 'rolling7_success_rate_pct', 'auth_return_rate_pct', 'gated_recovery_rate_pct']);
        wallpaperDailyTrend.forEach(day => rows.push(['daily', day.date, String(day.pageViewSessions), String(day.downloadSuccessSessions),
            String(day.successRateFromView), String(day.rolling7SuccessRateFromView), String(day.authReturnRate), String(day.gatedRecoveryRate)]));

        const csv = rows
            .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
            .join('\n');

        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `wallpaper-funnel-${funnelSource}-${days}d.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    return (
        <div className="p-6 md:p-8 space-y-8">
            {analyticsError && <p role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-200">{analyticsError}</p>}
            {/* Header */}
            <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-white mb-2 flex items-center gap-3">
                        <div className="rounded-xl border border-slate-600 bg-slate-800/60 p-3">
                            <p className="text-xs text-slate-300">สถานะข้อมูล Funnel v2</p>
                            <p className="text-sm font-semibold text-slate-100">{loading ? 'กำลังโหลดข้อมูล...' : measurementMessage}</p>
                            <p className="mt-1 text-xs text-slate-300">Rolling 7d: {hasCurrentData ? `${latestRolling7Rate.toFixed(2)}%` : 'ยังไม่มีข้อมูล v2'}</p>
                        </div>
                        <BarChart3 className="text-emerald-400" size={32} />
                        Analytics
                    </h1>
                    <p className="text-slate-400">สถิติการคลิกปุ่มและการใช้งานเว็บไซต์</p>
                </div>

                <div className="flex items-center gap-3">
                    {/* Period selector */}
                    <div className="flex bg-slate-800 rounded-lg overflow-hidden">
                        {[7, 30, 90].map((d) => (
                            <button
                                key={d}
                                onClick={() => setDays(d)}
                                className={`px-4 py-2 text-sm font-medium transition-colors ${
                                    days === d
                                        ? 'bg-emerald-500 text-white'
                                        : 'text-slate-400 hover:text-white'
                                }`}
                            >
                                {d}d
                            </button>
                        ))}
                    </div>

                    <button
                        onClick={() => { setShopRefresh(value => value + 1); void fetchData(); }}
                        aria-label="รีเฟรชรายงาน"
                        className="p-2 bg-slate-800 hover:bg-slate-700 rounded-lg text-slate-400 hover:text-white transition-colors"
                    >
                        <RefreshCw size={20} className={loading ? 'animate-spin' : ''} />
                    </button>
                </div>
            </header>

            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {loading
                    ? Array.from({ length: 4 }).map((_, i) => (
                          <div
                              key={i}
                              className="bg-slate-900/50 border border-slate-700/50 rounded-2xl p-6 h-40 animate-pulse"
                          />
                      ))
                    : summaryCards.map((card, idx) => (
                          <div
                              key={idx}
                              className="bg-slate-900/50 border border-slate-700/50 rounded-2xl p-6 shadow-xl backdrop-blur-sm relative overflow-hidden group"
                          >
                              <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform duration-500">
                                  <card.icon size={64} className={card.color} />
                              </div>
                              <div className="relative z-10 flex flex-col justify-between h-full">
                                  <div className={`p-3 rounded-xl w-fit mb-4 ${card.bg}`}>
                                      <card.icon size={24} className={card.color} />
                                  </div>
                                  <div>
                                      <h3 className="text-slate-400 text-sm font-medium mb-1">
                                          {card.title}
                                      </h3>
                                      <p className={`font-bold text-slate-100 ${
                                          card.title === 'หน้ายอดนิยม' ? 'text-lg truncate' : 'text-3xl'
                                      }`}>
                                          {card.value}
                                      </p>
                                      <p className="text-xs text-slate-500 mt-2">{card.desc}</p>
                                  </div>
                              </div>
                          </div>
                      ))}
            </div>

            <ShopClicksPanel days={days} refresh={shopRefresh} />

            {/* ---- Two-column: Top Buttons + Daily Trend ---- */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Top Buttons Table */}
                <div className="bg-slate-900/50 border border-slate-700/50 rounded-2xl p-6">
                    <h3 className="text-lg font-bold text-white mb-4">🔥 ปุ่มยอดนิยม</h3>

                    {loading ? (
                        <div className="space-y-3">
                            {Array.from({ length: 5 }).map((_, i) => (
                                <div key={i} className="h-10 bg-slate-800 rounded animate-pulse" />
                            ))}
                        </div>
                    ) : topButtons.length === 0 ? (
                        <p className="text-slate-500 text-sm">ยังไม่มีข้อมูล</p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="text-slate-400 border-b border-slate-700/50">
                                        <th className="text-left py-2 pr-4">#</th>
                                        <th className="text-left py-2 pr-4">Button Key</th>
                                        <th className="text-left py-2 pr-4">Page</th>
                                        <th className="text-right py-2 pr-4">Clicks</th>
                                        <th className="text-right py-2">Users</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {topButtons.map((btn, i) => (
                                        <tr
                                            key={btn.button_key}
                                            className="border-b border-slate-800/50 hover:bg-slate-800/30 transition-colors"
                                        >
                                            <td className="py-2 pr-4 text-slate-500">{i + 1}</td>
                                            <td className="py-2 pr-4 text-slate-200 font-mono text-xs">
                                                {btn.button_key}
                                            </td>
                                            <td className="py-2 pr-4 text-slate-400 truncate max-w-[120px]">
                                                {btn.page_path}
                                            </td>
                                            <td className="py-2 pr-4 text-right text-emerald-400 font-bold">
                                                {btn.clicks.toLocaleString()}
                                            </td>
                                            <td className="py-2 text-right text-blue-400">
                                                {btn.unique_users.toLocaleString()}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                {/* Daily Trend (Simple Bar Chart) */}
                <div className="bg-slate-900/50 border border-slate-700/50 rounded-2xl p-6">
                    <h3 className="text-lg font-bold text-white mb-4">📈 แนวโน้มรายวัน</h3>

                    {loading ? (
                        <div className="space-y-3">
                            {Array.from({ length: 5 }).map((_, i) => (
                                <div key={i} className="h-8 bg-slate-800 rounded animate-pulse" />
                            ))}
                        </div>
                    ) : dailyTrend.length === 0 ? (
                        <p className="text-slate-500 text-sm">ยังไม่มีข้อมูล</p>
                    ) : (
                        <div className="space-y-2">
                            {dailyTrend.map((day) => (
                                <div key={day.date} className="flex items-center gap-3">
                                    <span className="text-slate-400 text-xs w-20 shrink-0 font-mono">
                                        {day.date.slice(5)}
                                    </span>
                                    <div className="flex-1 bg-slate-800/50 rounded-full h-6 overflow-hidden">
                                        <div
                                            className="bg-gradient-to-r from-emerald-500 to-emerald-400 h-full rounded-full flex items-center justify-end pr-2 transition-all duration-500"
                                            style={{
                                                width: `${Math.max((day.clicks / maxClicks) * 100, 4)}%`,
                                            }}
                                        >
                                            <span className="text-xs font-bold text-white whitespace-nowrap">
                                                {day.clicks}
                                            </span>
                                        </div>
                                    </div>
                                    <span className="text-blue-400 text-xs w-16 text-right shrink-0">
                                        {day.unique_users} users
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Wallpaper Funnel */}
            <div className="bg-slate-900/50 border border-slate-700/50 rounded-2xl p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <h3 className="text-lg font-bold text-white">🧭 Wallpapers Conversion Funnel · วันเกิดและราศี</h3>
                    <div className="flex items-center gap-2 flex-wrap">
                        <div className="flex bg-slate-800 rounded-lg overflow-hidden w-fit">
                            <button
                                onClick={() => setFunnelSource('google_organic')}
                                className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                                    funnelSource === 'google_organic'
                                        ? 'bg-amber-500 text-black'
                                        : 'text-slate-300 hover:text-white'
                                }`}
                            >
                                Google Organic
                            </button>
                            <button
                                onClick={() => setFunnelSource('all')}
                                className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                                    funnelSource === 'all'
                                        ? 'bg-amber-500 text-black'
                                        : 'text-slate-300 hover:text-white'
                                }`}
                            >
                                All Sources
                            </button>
                        </div>
                        <button
                            disabled={loading || !wallpaperFunnel || !!analyticsError}
                            onClick={exportFunnelCsv}
                            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 transition-colors"
                        >
                            Export CSV
                        </button>
                    </div>
                </div>

                {loading ? (
                    <div className="space-y-3">
                        {Array.from({ length: 6 }).map((_, i) => (
                            <div key={i} className="h-9 bg-slate-800 rounded animate-pulse" />
                        ))}
                    </div>
                ) : !wallpaperFunnel || wallpaperFunnel.stages.length === 0 ? (
                    <p className="text-slate-500 text-sm">ยังไม่มีข้อมูล funnel ของ wallpapers</p>
                ) : (
                    <div className="space-y-3">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <div className="rounded-xl border border-slate-700/50 bg-slate-800/40 p-3">
                                <p className="text-xs text-slate-400">Current Success Rate</p>
                                <p className="text-xl font-bold text-emerald-400">{hasCurrentData ? `${currentSuccessRate.toFixed(2)}%` : '—'}</p>
                                <p className="text-[11px] text-slate-500">ส่งไฟล์ให้เบราว์เซอร์ / View sessions</p>
                            </div>
                            <div className="rounded-xl border border-slate-700/50 bg-slate-800/40 p-3">
                                <p className="text-xs text-slate-400">Previous Success Rate</p>
                                <p className="text-xl font-bold text-slate-100">{hasComparison ? `${previousSuccessRate.toFixed(2)}%` : '—'}</p>
                                <p className="text-[11px] text-slate-500">Previous {days} days</p>
                            </div>
                            <div className="rounded-xl border border-slate-700/50 bg-slate-800/40 p-3">
                                <p className="text-xs text-slate-400">Delta</p>
                                <p className={`text-xl font-bold ${successRateDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                    {hasComparison ? `${successRateDelta >= 0 ? '+' : ''}${successRateDelta.toFixed(2)} pp` : 'ยังไม่มีช่วงเปรียบเทียบ'}
                                </p>
                                <p className="text-[11px] text-slate-500">เฉพาะช่วงที่มีข้อมูล v2 เทียบกันได้</p>
                            </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div className="rounded-xl border border-slate-700/50 bg-slate-800/40 p-3">
                                <p className="text-xs text-slate-400">สัดส่วนที่ต้องล็อกอิน (จาก Click sessions)</p>
                                <p className="text-xl font-bold text-sky-300">{hasCurrentData ? `${authGateRate.toFixed(2)}%` : '—'}</p>
                                <p className="text-[11px] text-slate-500">เป็นข้อมูลสัดส่วนผู้ยังไม่ล็อกอิน ไม่ใช่ข้อผิดพลาด</p>
                            </div>
                            <div className="rounded-xl border border-slate-700/50 bg-slate-800/40 p-3">
                                <p className="text-xs text-slate-400">กลับมาหลังล็อกอิน (จากรายการที่พบ Gate)</p>
                                <p className="text-xl font-bold text-emerald-400">{wallpaperFunnel.gatedAttempts ? `${wallpaperFunnel.authReturnRate.toFixed(2)}%` : '—'}</p>
                                <p className="text-[11px] text-slate-500">{wallpaperFunnel.authReturnAttempts} / {wallpaperFunnel.gatedAttempts} รายการ</p>
                            </div>
                        </div>
                        <div className="rounded-xl border border-slate-700/50 bg-slate-800/40 p-3">
                            <p className="text-xs text-slate-300">ดาวน์โหลดต่อสำเร็จ (จากรายการที่พบ Gate)</p>
                            <p className="text-xl font-bold text-emerald-300">{wallpaperFunnel.gatedAttempts ? `${wallpaperFunnel.gatedRecoveryRate.toFixed(2)}%` : '—'}</p>
                            <p className="text-xs text-slate-400">{wallpaperFunnel.gatedSuccessAttempts} / {wallpaperFunnel.gatedAttempts} รายการ</p>
                        </div>
                        <p className="text-sm leading-relaxed text-slate-300">เก็บ Funnel v2 ทุกเหตุการณ์ แยกข้อมูลเดิม {wallpaperFunnel.legacyEventCount.toLocaleString()} เหตุการณ์ออกจากการคำนวณ ภาพทุกภาพยังต้องเป็นสมาชิก ไม่มี Guest Download</p>
                        <p className="text-xs leading-relaxed text-slate-400">Success หมายถึงเตรียมไฟล์และส่งให้เบราว์เซอร์แล้ว ไม่ได้ยืนยันการบันทึกลงเครื่อง อัตราแต่ละขั้นนับ session ที่เชื่อมกับขั้นอ้างอิง ส่วน Premium/Non-Premium นับรายการดาวน์โหลด</p>
                        {wallpaperFunnel.orphanClickAttempts > 0 && <p className="text-sm text-amber-200">มี {wallpaperFunnel.orphanClickAttempts} รายการที่ไม่พบ Page View ก่อนหน้าในช่วงนี้ ไม่นำมาปนกับ Funnel ของ View sessions</p>}
                        {wallpaperFunnel.breakdown && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div className="rounded-xl border border-slate-700/50 bg-slate-800/40 p-3">
                                    <p className="text-xs text-slate-400">Premium Success Rate (from Click)</p>
                                    <p className="text-xl font-bold text-amber-300">{wallpaperFunnel.breakdown.premium.successRateFromClick.toFixed(2)}%</p>
                                    <p className="text-[11px] text-slate-500">Clicks: {wallpaperFunnel.breakdown.premium.downloadClick.toLocaleString()} | Success: {wallpaperFunnel.breakdown.premium.downloadSuccess.toLocaleString()}</p>
                                </div>
                                <div className="rounded-xl border border-slate-700/50 bg-slate-800/40 p-3">
                                    <p className="text-xs text-slate-400">Non-Premium Success Rate (from Click)</p>
                                    <p className="text-xl font-bold text-cyan-300">{wallpaperFunnel.breakdown.nonPremium.successRateFromClick.toFixed(2)}%</p>
                                    <p className="text-[11px] text-slate-500">Clicks: {wallpaperFunnel.breakdown.nonPremium.downloadClick.toLocaleString()} | Success: {wallpaperFunnel.breakdown.nonPremium.downloadSuccess.toLocaleString()}</p>
                                </div>
                            </div>
                        )}
                        <p className="text-xs text-slate-400">
                            Sample sessions: <span className="text-white font-semibold">{wallpaperFunnel.sampleSize.toLocaleString()}</span>
                        </p>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="text-slate-400 border-b border-slate-700/50">
                                        <th className="text-left py-2 pr-3">Stage</th>
                                        <th className="text-right py-2 pr-3">Events (raw)</th>
                                        <th className="text-right py-2 pr-3">Sessions</th>
                                        <th className="text-right py-2 pr-3">% From View</th>
                                        <th className="text-right py-2">% From Reference</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {wallpaperFunnel.stages.map((stage) => (
                                        <tr key={stage.key} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                                            <td className="py-2 pr-3 text-slate-200">
                                                <p className="font-medium">{stage.label}</p>
                                                <p className="text-[11px] text-slate-500 font-mono">{stage.key}</p>
                                            </td>
                                            <td className="py-2 pr-3 text-right text-slate-200">{stage.events.toLocaleString()}</td>
                                            <td className="py-2 pr-3 text-right text-blue-400">{stage.uniqueSessions.toLocaleString()}</td>
                                            <td className="py-2 pr-3 text-right text-emerald-400">{stage.rateFromView.toFixed(2)}%</td>
                                            <td className="py-2 text-right text-amber-300">{stage.rateFromPrev.toFixed(2)}%<p className="text-[11px] text-slate-400">{stage.referenceLabel}</p></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        <div className="pt-2 space-y-2">
                            <h4 className="text-sm font-semibold text-slate-200">Daily Conversion Trend (Rolling 7d · Asia/Bangkok)</h4>
                            <p className="text-xs leading-relaxed text-slate-400">จัดรายการตามวันที่ชมหน้าก่อนกดดาวน์โหลด ผลลัพธ์สะสมถึงเวลาที่ออกรายงาน รวมการกลับมาหลังล็อกอินข้ามวัน</p>
                            {wallpaperDailyTrend.length === 0 ? (
                                <p className="text-xs text-slate-500">ยังไม่มีข้อมูลรายวันของ wallpapers</p>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-xs">
                                        <thead>
                                            <tr className="text-slate-400 border-b border-slate-700/50">
                                                <th className="text-left py-2 pr-3">Date</th>
                                                <th className="text-right py-2 pr-3">View sessions</th>
                                                <th className="text-right py-2 pr-3">Success Rate</th>
                                                <th className="text-right py-2 pr-3">Rolling 7d</th>
                                                <th className="text-right py-2 pr-3">Premium %</th>
                                                <th className="text-right py-2">Non-Premium %</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {wallpaperDailyTrend.slice(-21).map((row) => (
                                                <tr key={row.date} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                                                    <td className="py-2 pr-3 text-slate-300 font-mono">{row.date}</td>
                                                    <td className="py-2 pr-3 text-right text-slate-300">{row.pageViewSessions.toLocaleString()}</td>
                                                    <td className="py-2 pr-3 text-right text-emerald-300">{row.successRateFromView.toFixed(2)}%</td>
                                                    <td className="py-2 pr-3 text-right text-cyan-300 font-semibold">{row.rolling7SuccessRateFromView.toFixed(2)}%</td>
                                                    <td className="py-2 pr-3 text-right text-amber-300">{row.premiumSuccessRateFromClick.toFixed(2)}%</td>
                                                    <td className="py-2 text-right text-blue-300">{row.nonPremiumSuccessRateFromClick.toFixed(2)}%</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
