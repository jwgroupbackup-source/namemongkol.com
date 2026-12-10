export interface WallpaperAnalyticsRow {
    button_key: string;
    session_id: string | null;
    created_at: string;
    metadata: Record<string, unknown> | null;
}

const VIEW = 'wallpapers.page.view';
const DETAIL = 'wallpapers.card.open_detail';
const CLICK = 'wallpapers.detail.download_click';
const GATE = 'wallpapers.download.auth_gate';
const LOGIN = 'wallpapers.download.login_view';
const RETURN = 'wallpapers.download.auth_return';
const START = 'wallpapers.download.start';
const SUCCESS = 'wallpapers.download.success';
export const WALLPAPER_FUNNEL_KEYS = [VIEW, DETAIL, CLICK, GATE, LOGIN, RETURN, START, SUCCESS];

export const rate = (numerator: number, denominator: number) => denominator > 0
    ? Number((100 * numerator / denominator).toFixed(2)) : 0;

function time(row: WallpaperAnalyticsRow): number {
    const client = row.metadata?.client_occurred_at;
    return typeof client === 'number' && Number.isFinite(client) ? client : Date.parse(row.created_at);
}

function v2Rows(rows: WallpaperAnalyticsRow[], source: string) {
    return rows.filter(row => row.metadata?.tracking_version === 2 && row.session_id
        && (source === 'all' || row.metadata?.traffic_source === source));
}

interface Attempt {
    session: string;
    premium: boolean;
    wallpaperId: unknown;
    click: number;
    events: Map<string, number>;
}

/** Rates are intersections, never ratios of unrelated event/session populations. */
export function buildWallpaperFunnel(rows: WallpaperAnalyticsRow[], source = 'all') {
    const current = v2Rows(rows, source);
    const views = new Map<string, number>();
    for (const row of current) {
        if (row.button_key === VIEW) views.set(row.session_id!, Math.min(views.get(row.session_id!) ?? Infinity, time(row)));
    }
    const ordered = [...current].sort((a, b) => time(a) - time(b));
    const attempts = new Map<string, Attempt>();
    for (const row of ordered) {
        const id = row.metadata?.download_attempt_id;
        if (row.button_key !== CLICK || typeof id !== 'string' || !id) continue;
        const key = `${row.session_id}:${id}`;
        if (!attempts.has(key)) attempts.set(key, { session: row.session_id!, premium: row.metadata?.premium === true,
            wallpaperId: row.metadata?.wallpaper_id, click: time(row), events: new Map([[CLICK, time(row)]]) });
    }
    for (const row of ordered) {
        const attempt = attempts.get(`${row.session_id}:${row.metadata?.download_attempt_id}`);
        if (!attempt || row.metadata?.wallpaper_id !== attempt.wallpaperId || time(row) < attempt.click) continue;
        if (!attempt.events.has(row.button_key)) attempt.events.set(row.button_key, time(row));
    }
    const has = (attempt: Attempt, key: string, after = CLICK) => {
        const at = attempt.events.get(key);
        const from = attempt.events.get(after);
        return at !== undefined && from !== undefined && at >= from;
    };
    const clicked = [...attempts.values()];
    const gated = clicked.filter(attempt => has(attempt, GATE));
    const returned = gated.filter(attempt => has(attempt, RETURN, GATE));
    const successful = (attempt: Attempt) => has(attempt, START) && has(attempt, SUCCESS, START);
    const sets = new Map<string, Set<string>>(WALLPAPER_FUNNEL_KEYS.map(key => [key, new Set()]));
    sets.set(VIEW, new Set(views.keys()));
    for (const row of current) {
        if (row.button_key === DETAIL && time(row) >= (views.get(row.session_id!) ?? Infinity)) sets.get(DETAIL)!.add(row.session_id!);
    }
    for (const attempt of clicked) {
        if (attempt.click < (views.get(attempt.session) ?? Infinity)) continue;
        sets.get(CLICK)!.add(attempt.session);
        if (has(attempt, GATE)) {
            sets.get(GATE)!.add(attempt.session);
            if (has(attempt, LOGIN, GATE)) sets.get(LOGIN)!.add(attempt.session);
            if (has(attempt, RETURN, GATE)) sets.get(RETURN)!.add(attempt.session);
        }
        if (has(attempt, START)) sets.get(START)!.add(attempt.session);
        if (successful(attempt)) sets.get(SUCCESS)!.add(attempt.session);
    }
    const definitions = [
        [VIEW, 'Page View', VIEW, 'Page View'],
        [DETAIL, 'Open Detail (optional)', VIEW, 'Page View'],
        [CLICK, 'Click Download', VIEW, 'Page View'],
        [GATE, 'Login Required', CLICK, 'Click Download'],
        [LOGIN, 'Login Page Viewed', GATE, 'Login Required'],
        [RETURN, 'Returned as Member', GATE, 'Login Required'],
        [START, 'Download Start', CLICK, 'Click Download'],
        [SUCCESS, 'File Sent to Browser', START, 'Download Start'],
    ];
    const stages = definitions.map(([key, label, parent, referenceLabel]) => ({
        key, label, referenceLabel,
        events: current.filter(row => row.button_key === key).length,
        uniqueSessions: sets.get(key)!.size,
        rateFromView: rate(sets.get(key)!.size, views.size),
        rateFromPrev: rate(sets.get(key)!.size, sets.get(parent)!.size),
    }));
    const segment = (premium: boolean) => {
        const selected = clicked.filter(attempt => attempt.premium === premium);
        return {
            downloadClick: selected.length,
            authGate: selected.filter(attempt => has(attempt, GATE)).length,
            authReturn: selected.filter(attempt => has(attempt, GATE) && has(attempt, RETURN, GATE)).length,
            guestAllowed: 0,
            downloadStart: selected.filter(attempt => has(attempt, START)).length,
            downloadSuccess: selected.filter(successful).length,
            successRateFromClick: rate(selected.filter(successful).length, selected.length),
        };
    };
    return {
        trackingVersion: 2,
        source,
        stages,
        sampleSize: views.size,
        clickSessions: sets.get(CLICK)!.size,
        authGateRateFromClick: rate(sets.get(GATE)!.size, sets.get(CLICK)!.size),
        guestAllowedRateFromClick: 0,
        gatedAttempts: gated.length,
        authReturnAttempts: returned.length,
        gatedSuccessAttempts: gated.filter(successful).length,
        authReturnRate: rate(returned.length, gated.length),
        gatedRecoveryRate: rate(gated.filter(successful).length, gated.length),
        legacyEventCount: rows.filter(row => row.metadata?.tracking_version !== 2
            && (source === 'all' || row.metadata?.traffic_source === source)).length,
        orphanClickAttempts: clicked.filter(attempt => attempt.click < (views.get(attempt.session) ?? Infinity)).length,
        breakdown: { premium: segment(true), nonPremium: segment(false) },
    };
}

export function bangkokDate(timestamp: string | number): string {
    return new Date(new Date(timestamp).getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}

/** Keep every attempt with the view that preceded its click, even across midnight. */
function wallpaperCohorts(rows: WallpaperAnalyticsRow[]) {
    const ordered = [...rows].sort((a, b) => time(a) - time(b));
    const byDay = new Map<string, WallpaperAnalyticsRow[]>();
    const latestView = new Map<string, string>();
    const attemptDay = new Map<string, string>();
    const append = (day: string, row: WallpaperAnalyticsRow) => {
        if (!byDay.has(day)) byDay.set(day, []);
        byDay.get(day)!.push(row);
    };
    for (const row of ordered) {
        const day = bangkokDate(row.created_at);
        if (row.button_key === VIEW) {
            latestView.set(row.session_id!, day);
            append(day, row);
        } else if (row.button_key === DETAIL) {
            append(latestView.get(row.session_id!) ?? day, row);
        } else if (row.button_key === CLICK) {
            const key = `${row.session_id}:${row.metadata?.download_attempt_id}`;
            if (!attemptDay.has(key)) attemptDay.set(key, latestView.get(row.session_id!) ?? day);
            append(attemptDay.get(key)!, row);
        }
    }
    for (const row of ordered) {
        if (row.button_key === VIEW || row.button_key === DETAIL || row.button_key === CLICK) continue;
        const day = attemptDay.get(`${row.session_id}:${row.metadata?.download_attempt_id}`);
        if (day) append(day, row);
    }
    return byDay;
}

/** Cohort outcomes accumulate until report end; rolling counts union sessions. */
export function buildWallpaperTrend(rows: WallpaperAnalyticsRow[], source: string, start: string, end: string) {
    const first = bangkokDate(start);
    const last = bangkokDate(end);
    const startAt = Date.parse(start);
    const endAt = Date.parse(end);
    const cohorts = wallpaperCohorts(v2Rows(rows, source).filter(row => Date.parse(row.created_at) < endAt));
    const trend = [];
    for (let cursor = Date.parse(`${first}T00:00:00Z`); cursor <= Date.parse(`${last}T00:00:00Z`); cursor += 86_400_000) {
        const date = new Date(cursor).toISOString().slice(0, 10);
        const rollingStart = new Date(cursor - 6 * 86_400_000).toISOString().slice(0, 10);
        const dayRows = (cohorts.get(date) ?? []).filter(row => (row.button_key !== VIEW && row.button_key !== CLICK)
            || Date.parse(row.created_at) >= startAt);
        const rollingRows = [...cohorts].filter(([day]) => day >= rollingStart && day <= date).flatMap(([, entries]) => entries);
        const daily = buildWallpaperFunnel(dayRows, source);
        const rolling = buildWallpaperFunnel(rollingRows, source);
        const success = daily.stages.find(stage => stage.key === SUCCESS)!;
        trend.push({ date, pageViewSessions: daily.sampleSize, clickSessions: daily.clickSessions,
            downloadSuccessSessions: success.uniqueSessions, successRateFromView: success.rateFromView,
            rolling7SuccessRateFromView: rolling.stages.find(stage => stage.key === SUCCESS)!.rateFromView,
            authGateRateFromClick: daily.authGateRateFromClick, guestAllowedRateFromClick: 0,
            authReturnRate: daily.authReturnRate, gatedRecoveryRate: daily.gatedRecoveryRate,
            premiumClick: daily.breakdown.premium.downloadClick, premiumSuccess: daily.breakdown.premium.downloadSuccess,
            premiumSuccessRateFromClick: daily.breakdown.premium.successRateFromClick,
            nonPremiumClick: daily.breakdown.nonPremium.downloadClick, nonPremiumSuccess: daily.breakdown.nonPremium.downloadSuccess,
            nonPremiumSuccessRateFromClick: daily.breakdown.nonPremium.successRateFromClick });
    }
    return trend;
}

export async function readAllWallpaperEvents(
    fetchPage: (from: number, to: number) => PromiseLike<{ data: WallpaperAnalyticsRow[] | null; error: { message: string } | null }>,
) {
    const rows: WallpaperAnalyticsRow[] = [];
    const pageSize = 500;
    for (let from = 0; ; from += pageSize) {
        const result = await fetchPage(from, from + pageSize - 1);
        if (result.error) throw new Error(result.error.message);
        if (!result.data) throw new Error('Analytics data unavailable');
        rows.push(...result.data);
        if (result.data.length < pageSize) return rows;
    }
}
