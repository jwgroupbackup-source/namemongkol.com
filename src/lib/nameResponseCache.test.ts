import { describe, expect, it } from 'vitest';
import { createPublicNamesRequestUrl } from '@/app/search/searchResultCache';
import { publicNameHeaders } from './nameResponseCache';

describe('shared cache for public name filters', () => {
    it('tags the normal hourly filter combinations and respects the original filters', () => {
        const filters = { day: 'monday', gender: 'female', initial: 'ก' };
        const seed = [Math.floor(Date.now() / 3_600_000), 'monday', 'female', 'ก'].join('|');
        const url = new URL(createPublicNamesRequestUrl(filters, 1, seed), 'https://example.test');
        expect(publicNameHeaders(url.searchParams, 'database')).toEqual({
            'Cache-Control': 'public, max-age=0, s-maxage=3600, stale-while-revalidate=60',
            'Vercel-Cache-Tag': 'public-names',
        });
        const hour = Math.floor(Date.now() / 3_600_000);
        url.searchParams.set('seed', [hour - 2, 'monday', 'female', 'ก'].join('|'));
        expect(publicNameHeaders(url.searchParams, 'database')['Cache-Control']).toBe('no-store');
        url.searchParams.set('seed', [hour - 1, 'monday', 'female', 'ก'].join('|'));
        expect(publicNameHeaders(url.searchParams, 'database')['Cache-Control']).toContain('s-maxage=3600');
        url.searchParams.set('gender', 'male');
        expect(publicNameHeaders(url.searchParams, 'database')['Cache-Control']).toBe('no-store');
        url.searchParams.delete('seed');
        expect(publicNameHeaders(url.searchParams, 'database')['Cache-Control']).toContain('s-maxage=3600');
        expect(publicNameHeaders(url.searchParams, 'fallback')['Cache-Control']).toBe('no-store');
    });

    it.each(['q=abc', 'reviewed=1&q=ใจ', 'seed=admin-draw', 'day=constructor',
        'page=1000000', 'limit=-1', 'initial=hello', 'gender=female&gender=male', 'v=random', 'x=1'])(
        'avoids long-lived entries for %s', query => {
            expect(publicNameHeaders(new URLSearchParams(query), 'database')).toEqual({ 'Cache-Control': 'no-store' });
        },
    );
});
