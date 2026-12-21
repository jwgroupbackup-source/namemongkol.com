import { createClient } from '@supabase/supabase-js';
import { premiumNamesRaw } from '@/data/premiumNamesRaw';
import { countRawNameLines } from '@/lib/nameCounts';
import { unstable_cache } from 'next/cache';

export const PUBLIC_STATS_REVALIDATE_SECONDS = 300;
let cachedPremiumNameCount: number | undefined;

export const emptyActivityCounts = {
    analysis: 0,
    wallpaper: 0,
    phone: 0,
    palm: 0,
    premium: 0,
    total: 0,
};

export type PublicActivityCounts = typeof emptyActivityCounts;

export type PublicAggregateStats = {
    success: boolean;
    onlineNow: number;
    totals: {
        members: number;
        analyses: number;
        names: number;
        premiumNames: number;
        reviews: number;
    };
    stats: {
        totalUsers: number;
        totalAnalyses: number;
        weeklyAnalyses: number;
        avgRating: number;
        reviewCount: number;
        totalApprovedReviews: number;
        totalNames: number;
        totalPremiumNames: number;
    };
    counts: PublicActivityCounts;
    ts: string;
};

export function getPublicStatsCacheHeaders(success: boolean) {
    if (!success) return { 'Cache-Control': 'no-store' };
    return {
        'Cache-Control': `public, s-maxage=${PUBLIC_STATS_REVALIDATE_SECONDS}, stale-while-revalidate=300`,
    };
}

export function fallbackPublicAggregateStats(): PublicAggregateStats {
    return {
        success: false,
        onlineNow: 0,
        totals: {
            members: 0,
            analyses: 0,
            names: 0,
            premiumNames: 0,
            reviews: 0,
        },
        stats: {
            totalUsers: 0,
            totalAnalyses: 0,
            weeklyAnalyses: 0,
            avgRating: 0,
            reviewCount: 0,
            totalApprovedReviews: 0,
            totalNames: 0,
            totalPremiumNames: 0,
        },
        counts: { ...emptyActivityCounts },
        ts: new Date().toISOString(),
    };
}

function getServiceClient() {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

    if (!supabaseUrl || !supabaseKey) {
        return null;
    }

    return createClient(
        supabaseUrl,
        supabaseKey,
        { auth: { persistSession: false } },
    );
}

const countValue = (result: { count: number | null; error?: unknown } | null | undefined) => {
    if (!result || result.error) return 0;
    return result.count ?? 0;
};

// /search renders only the weekly activity and review badges. Keep its cache
// independent of the online counters, including their shorter lifetime and tags.
async function fetchSearchStats(supabase: ReturnType<typeof getServiceClient>, now: Date) {
    if (!supabase) {
        return { success: false, stats: { weeklyAnalyses: 0, avgRating: 0, reviewCount: 0 } };
    }
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const [weekly, reviews] = await Promise.all([
        supabase.from('analysis_results').select('*', { count: 'exact', head: true }).gte('created_at', weekAgo),
        supabase.from('reviews').select('rating').eq('status', 'approved'),
    ]);
    const ratings = reviews.error ? [] : reviews.data ?? [];
    const reviewCount = ratings.length;
    const avgRating = reviewCount > 0
        ? ratings.reduce((sum, row: { rating: number | null }) => sum + (row.rating ?? 0), 0) / reviewCount
        : 0;
    return {
        success: !weekly.error && !reviews.error,
        stats: { weeklyAnalyses: countValue(weekly), avgRating: Number(avgRating.toFixed(1)), reviewCount },
    };
}

export const getCachedSearchStats = unstable_cache(
    () => fetchSearchStats(getServiceClient(), new Date()),
    ['public-search-stats:v1'],
    { revalidate: 3600 },
);

export async function fetchPublicAggregateStats(): Promise<PublicAggregateStats> {
    const now = new Date();
    const supabase = getServiceClient();

    if (!supabase) {
        return fallbackPublicAggregateStats();
    }

    const ago5m = new Date(now.getTime() - 5 * 60 * 1000).toISOString();
    const ago30m = new Date(now.getTime() - 30 * 60 * 1000).toISOString();
    // HEAD drops the Postgres error body. Request just one row with an exact
    // count so we can distinguish an older schema from an actual read failure.
    const namesTotalPromise = supabase
        .from('auspicious_names')
        .select('name', { count: 'exact' })
        .limit(1)
        .neq('publication_status', 'hidden');

    const [
        onlineRes,
        eventsRes,
        analysisTotalRes,
        searchStats,
        userTotalRes,
        initialNamesTotalRes,
    ] = await Promise.all([
        supabase.from('user_action_events').select('session_id').gte('created_at', ago5m),
        supabase.from('user_action_events').select('button_key').gte('created_at', ago30m),
        supabase.from('analysis_results').select('*', { count: 'exact', head: true }),
        fetchSearchStats(supabase, now),
        supabase.from('user_profiles').select('*', { count: 'exact', head: true }),
        namesTotalPromise,
    ]);

    const namesTotalRes = initialNamesTotalRes.error?.code === '42703' && /\bpublication_status\b/i.test(initialNamesTotalRes.error.message)
        ? await supabase.from('auspicious_names').select('*', { count: 'exact', head: true })
        : initialNamesTotalRes;

    const onlineNow = onlineRes.error || !onlineRes.data
        ? 0
        : new Set(
            onlineRes.data
                .map((row: { session_id: string | null }) => row.session_id)
                .filter(Boolean),
        ).size;

    const counts: PublicActivityCounts = { ...emptyActivityCounts };

    if (!eventsRes.error && eventsRes.data) {
        for (const row of eventsRes.data as { button_key: string | null }[]) {
            const key = row.button_key ?? '';
            counts.total++;

            if (
                key.startsWith('name_analysis') ||
                key.startsWith('home.') ||
                key.startsWith('search.') ||
                key.startsWith('meaning.')
            ) {
                counts.analysis++;
            } else if (key.startsWith('wallpapers')) {
                counts.wallpaper++;
            } else if (key.startsWith('phone_analysis') || key.startsWith('phone.')) {
                counts.phone++;
            } else if (key.startsWith('palm_analysis') || key.startsWith('aura')) {
                counts.palm++;
            } else if (
                key.startsWith('premium') ||
                key.includes('unlock') ||
                key.includes('topup') ||
                key.includes('deduct')
            ) {
                counts.premium++;
            }
        }
    }

    const totalUsers = countValue(userTotalRes);
    const totalAnalyses = countValue(analysisTotalRes);
    const { weeklyAnalyses, reviewCount, avgRating } = searchStats.stats;
    const totalNames = countValue(namesTotalRes);
    // The bundled list is immutable until the next deployment.
    const totalPremiumNames = cachedPremiumNameCount ??= countRawNameLines(premiumNamesRaw);
    return {
        success: true,
        onlineNow,
        totals: {
            members: totalUsers,
            analyses: totalAnalyses,
            names: totalNames,
            premiumNames: totalPremiumNames,
            reviews: reviewCount,
        },
        stats: {
            totalUsers,
            totalAnalyses,
            weeklyAnalyses,
            avgRating,
            reviewCount,
            totalApprovedReviews: reviewCount,
            totalNames,
            totalPremiumNames,
        },
        counts,
        ts: now.toISOString(),
    };
}

// Both public stats endpoints expose the same aggregate. Share one tagged
// cache entry so a refresh does not run the same database work twice.
export const getCachedPublicAggregateStats = unstable_cache(
    fetchPublicAggregateStats,
    ['public-aggregate-stats:v5'],
    {
        revalidate: PUBLIC_STATS_REVALIDATE_SECONDS,
        tags: ['public-stats', 'public-live-stats'],
    },
);
