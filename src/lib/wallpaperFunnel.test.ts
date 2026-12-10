import { describe, expect, it, vi } from 'vitest';
import { bangkokDate, buildWallpaperFunnel, buildWallpaperTrend, readAllWallpaperEvents, type WallpaperAnalyticsRow } from './wallpaperFunnel';

const base = Date.parse('2026-12-10T01:00:00Z');
function row(key: string, session = 'session-a', attempt = 'attempt-1', offset = 0, extra = {}): WallpaperAnalyticsRow {
    return { button_key: `wallpapers.${key}`, session_id: session, created_at: new Date(base + offset).toISOString(),
        metadata: { tracking_version: 2, traffic_source: 'google_organic', download_attempt_id: attempt, wallpaper_id: 2,
            premium: false, client_occurred_at: base + offset, ...extra } };
}
function completed(session = 'session-a', attempt = 'attempt-1') {
    return [row('page.view', session, attempt), row('detail.download_click', session, attempt, 1),
        row('download.auth_gate', session, attempt, 2), row('download.login_view', session, attempt, 3),
        row('download.auth_return', session, attempt, 4), row('download.start', session, attempt, 5), row('download.success', session, attempt, 6)];
}

describe('wallpaper funnel v2', () => {
    it('allows a direct card download without Open Detail and keeps auth as a branch', () => {
        const result = buildWallpaperFunnel(completed().reverse(), 'google_organic');
        expect(result.sampleSize).toBe(1);
        expect(result.stages.find(stage => stage.key === 'wallpapers.card.open_detail')!.uniqueSessions).toBe(0);
        expect(result.stages.find(stage => stage.key === 'wallpapers.download.start')!.rateFromPrev).toBe(100);
        expect(result.authReturnRate).toBe(100);
        expect(result.gatedRecoveryRate).toBe(100);
        expect(result.breakdown.nonPremium.successRateFromClick).toBe(100);
    });
    it('does not join another image or attempt in the same session to a successful gate', () => {
        const data = [row('page.view'), row('detail.download_click', 'session-a', 'a', 1), row('download.auth_gate', 'session-a', 'a', 2),
            row('detail.download_click', 'session-a', 'b', 3), row('download.start', 'session-a', 'b', 4),
            row('download.success', 'session-a', 'b', 5), row('download.auth_return', 'session-a', 'a', 6, { wallpaper_id: 999 })];
        const result = buildWallpaperFunnel(data);
        expect(result.gatedAttempts).toBe(1);
        expect(result.authReturnAttempts).toBe(0);
        expect(result.gatedRecoveryRate).toBe(0);
        expect(result.breakdown.nonPremium.successRateFromClick).toBe(50);
    });
    it('deduplicates repeated success events and excludes sampled legacy data', () => {
        const data = [...completed(), row('download.success', 'session-a', 'attempt-1', 10),
            row('page.view', 'old', 'old', 0, { tracking_version: 1 })];
        const result = buildWallpaperFunnel(data);
        expect(result.sampleSize).toBe(1);
        expect(result.legacyEventCount).toBe(1);
        expect(result.breakdown.nonPremium.downloadSuccess).toBe(1);
    });
    it('excludes orphan clicks and incomplete/out-of-order events instead of rates over 100%', () => {
        const result = buildWallpaperFunnel([...completed(), row('detail.download_click', 'orphan'), row('download.success', 'orphan'),
            row('page.view', 'no-start'), row('detail.download_click', 'no-start', 'second', 1), row('download.success', 'no-start', 'second', 2)]);
        expect(result.orphanClickAttempts).toBe(1);
        for (const stage of result.stages) {
            expect(stage.rateFromView).toBeLessThanOrEqual(100);
            expect(stage.rateFromPrev).toBeLessThanOrEqual(100);
        }
        expect(result.stages.find(stage => stage.key.endsWith('download.success'))!.uniqueSessions).toBe(1);
        const reversed = buildWallpaperFunnel([row('page.view'), row('download.start', 'session-a', 'attempt-1', 1),
            row('detail.download_click', 'session-a', 'attempt-1', 2), row('download.success', 'session-a', 'attempt-1', 3)]);
        expect(reversed.breakdown.nonPremium.downloadSuccess).toBe(0);
    });
    it('filters all metrics by the original acquisition source', () => {
        const data = [...completed(), ...completed('direct').map(item => ({ ...item, metadata: { ...item.metadata, traffic_source: 'direct' } }))];
        expect(buildWallpaperFunnel(data, 'google_organic').gatedAttempts).toBe(1);
        expect(buildWallpaperFunnel(data, 'all').gatedAttempts).toBe(2);
    });
    it('uses calendar days in Bangkok and unions repeated sessions in a rolling window', () => {
        expect(bangkokDate('2026-12-09T17:00:00Z')).toBe('2026-12-10');
        const data = [...completed(), { ...row('page.view'), created_at: '2026-12-11T01:00:00Z',
            metadata: { tracking_version: 2, traffic_source: 'google_organic', client_occurred_at: base + 86_400_000 } }];
        const trend = buildWallpaperTrend(data, 'google_organic', '2026-12-10T00:00:00Z', '2026-12-13T01:00:00Z');
        expect(trend).toHaveLength(4);
        expect(trend[1].successRateFromView).toBe(0);
        expect(trend[1].rolling7SuccessRateFromView).toBe(100);
        expect(trend[2].pageViewSessions).toBe(0);
    });
    it('reads beyond the default row limit and fails on partial query errors', async () => {
        const records = Array.from({ length: 1205 }, () => row('page.view'));
        const fetchPage = vi.fn(async (from: number, to: number) => ({ data: records.slice(from, to + 1), error: null }));
        expect(await readAllWallpaperEvents(fetchPage)).toHaveLength(1205);
        expect(fetchPage.mock.calls).toEqual([[0, 499], [500, 999], [1000, 1499]]);
        await expect(readAllWallpaperEvents(async () => ({ data: null, error: { message: 'Unavailable' } }))).rejects.toThrow('Unavailable');
    });
    it('attributes a post-midnight OAuth completion to the original view cohort', () => {
        const beforeMidnight = Date.parse('2026-12-09T16:59:00Z');
        const afterMidnight = Date.parse('2026-12-09T17:01:00Z');
        const data: WallpaperAnalyticsRow[] = completed().map((entry, index) => {
            const at = (index <= 2 ? beforeMidnight : afterMidnight) + index;
            return { ...entry, created_at: new Date(at).toISOString(), metadata: { ...entry.metadata, client_occurred_at: at } };
        });
        data.push({ ...row('page.view'), created_at: '2026-12-09T17:00:59Z',
            metadata: { tracking_version: 2, traffic_source: 'google_organic', client_occurred_at: afterMidnight - 1000 } });
        const trend = buildWallpaperTrend(data, 'google_organic', '2026-12-09T00:00:00Z', '2026-12-10T10:00:00Z');
        expect(trend[0].date).toBe('2026-12-09');
        expect(trend[0].downloadSuccessSessions).toBe(1);
        expect(trend[0].authReturnRate).toBe(100);
        expect(trend[0].gatedRecoveryRate).toBe(100);
        expect(trend[1].downloadSuccessSessions).toBe(0);
        expect(trend[1].rolling7SuccessRateFromView).toBe(100);
    });
    it('excludes first-day entries before the requested report start', () => {
        const data = completed();
        const trend = buildWallpaperTrend(data, 'all', new Date(base + 1000).toISOString(), new Date(base + 3600_000).toISOString());
        expect(trend[0].pageViewSessions).toBe(0);
        expect(trend[0].clickSessions).toBe(0);
        expect(trend[0].nonPremiumClick).toBe(0);
    });
});
