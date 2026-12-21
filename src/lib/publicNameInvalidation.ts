import { revalidatePath, revalidateTag } from 'next/cache';

// 'max' may serve one more stale response. A visibility change must block on
// fresh data, including older URLs cached by the CDN and warm process snapshots.
export function expireNameVisibility() {
    for (const tag of ['public-names', 'premium-names', 'public-stats', 'public-live-stats']) {
        revalidateTag(tag, { expire: 0 });
    }
    for (const path of [
        '/search', '/premium-search', '/premium-analysis', '/sitemap.xml',
        '/api/public/names', '/api/public/popular-names', '/api/public/name-suggestions',
        '/api/public/premium-names',
    ]) revalidatePath(path);
    revalidatePath('/names', 'layout');
    revalidatePath('/meaning', 'layout');
    revalidatePath('/api/public/name-initials/[letter]', 'page');
}
