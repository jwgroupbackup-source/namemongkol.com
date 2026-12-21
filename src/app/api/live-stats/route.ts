import { NextResponse } from 'next/server';
import {
    fallbackPublicAggregateStats,
    getCachedPublicAggregateStats,
    getPublicStatsCacheHeaders,
} from '@/lib/publicStats';

export const revalidate = 300;

export async function GET() {
    try {
        const aggregate = await getCachedPublicAggregateStats();
        return NextResponse.json(aggregate, { headers: getPublicStatsCacheHeaders(aggregate.success) });
    } catch (err) {
        console.error('[live-stats]', err);

        return NextResponse.json(fallbackPublicAggregateStats(), { headers: getPublicStatsCacheHeaders(false) });
    }
}
