import { isThaiNameInitial } from '@/data/thaiInitials';
import { thaksaConfig } from '@/data/thaksa';
import { SEARCH_DATA_VERSION } from '@/app/search/searchResultCache';

// These endpoints vary by the full query string. Free text, one-off draws and
// unknown parameters would make an unbounded number of shared cache entries.
const filterKeys = new Set(['v', 'day', 'gender', 'initial', 'page', 'limit', 'reviewed', 'discovery', 'q', 'seed']);
const noStore = { 'Cache-Control': 'no-store' };

export function publicNameHeaders(params: URLSearchParams, source: string | undefined, letter?: string) {
    if (source !== 'database' || params.get('q')) return noStore;
    for (const key of params.keys()) {
        if (!filterKeys.has(key) || params.getAll(key).length > 1) return noStore;
    }
    const day = params.get('day') ?? 'all';
    const gender = params.get('gender') ?? 'all';
    const initial = letter ?? params.get('initial') ?? 'all';
    const seed = params.get('seed');
    // A page rendered at 10:55 is still current at 11:05. Admit only the two
    // hourly buckets that can overlap the ISR lifetime and the exact filters.
    const hour = Math.floor(Date.now() / 3_600_000);
    const isPageSeed = (bucket: number) => seed === [bucket, day, gender, initial].join('|');
    if ((day !== 'all' && !Object.hasOwn(thaksaConfig, day))
        || !['all', 'male', 'female', 'neutral'].includes(gender)
        || (initial !== 'all' && !isThaiNameInitial(initial))
        || !/^[1-9]\d{0,2}$/.test(params.get('page') ?? '1')
        || !/^(?:[1-9]|[1-4]\d|50)$/.test(params.get('limit') ?? '30')
        || !/^[01]$/.test(params.get('reviewed') ?? '0')
        || !/^[01]$/.test(params.get('discovery') ?? '0')
        || (params.has('v') && params.get('v') !== SEARCH_DATA_VERSION)
        || (seed && !isPageSeed(hour) && !isPageSeed(hour - 1))) return noStore;
    return {
        'Cache-Control': 'public, max-age=0, s-maxage=3600, stale-while-revalidate=60',
        'Vercel-Cache-Tag': 'public-names',
    };
}
