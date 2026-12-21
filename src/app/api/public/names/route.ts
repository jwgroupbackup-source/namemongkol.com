import { NextRequest, NextResponse } from 'next/server';
import { thaksaConfig, type DayKey } from '@/data/thaksa';
import { queryPublicNames, type PublicNameGender } from '@/lib/publicNames';

import { publicNameHeaders } from '@/lib/nameResponseCache';

export const revalidate = 3600;

export async function GET(request: NextRequest) {
    try {
        const params = request.nextUrl.searchParams;
        const rawDay = params.get('day') ?? 'all';
        const rawGender = params.get('gender') ?? 'all';
        const day = rawDay === 'all' || Object.hasOwn(thaksaConfig, rawDay) ? rawDay as DayKey | 'all' : 'all';
        const gender = ['all', 'male', 'female', 'neutral'].includes(rawGender)
            ? rawGender as PublicNameGender | 'all'
            : 'all';
        const page = Number.parseInt(params.get('page') ?? '1', 10);
        const limit = Number.parseInt(params.get('limit') ?? '30', 10);
        const result = await queryPublicNames({
            reviewedOnly: params.get('reviewed') === '1',
            discoveryOnly: params.get('reviewed') === '1' && params.get('discovery') === '1',
            search: params.get('reviewed') === '1' ? params.get('q')?.slice(0, 100) : undefined,
            day,
            gender,
            initial: params.get('initial') ?? 'all',
            page: Number.isFinite(page) ? page : 1,
            limit: Number.isFinite(limit) ? limit : 30,
            featuredSeed: params.get('seed')?.slice(0, 100) || undefined,
        });

        return NextResponse.json({
            success: true,
            ...result,
        }, {
            headers: publicNameHeaders(params, result.dataSource),
        });

    } catch (err) {
        console.error('Failed to fetch /names:', err);
        return NextResponse.json(
            { success: false, data: [], total: 0, page: 1, pageSize: 30, totalPages: 1 },
            { status: 500, headers: { 'Cache-Control': 'no-store' } }
        );
    }
}
