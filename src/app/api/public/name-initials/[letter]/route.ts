import { NextResponse } from 'next/server';
import { THAI_NAME_INITIALS, isThaiNameInitial } from '@/data/thaiInitials';
import { queryPublicNames } from '@/lib/publicNames';
import { publicNameHeaders } from '@/lib/nameResponseCache';

export const revalidate = 3600;

export function generateStaticParams() {
    return THAI_NAME_INITIALS.map((letter) => ({ letter }));
}

export async function GET(
    request: Request,
    { params }: { params: Promise<{ letter: string }> },
) {
    const { letter } = await params;
    const filters = new URL(request.url).searchParams;
    const featuredSeed = filters.get('seed')?.slice(0, 100) || undefined;

    if (!isThaiNameInitial(letter)) {
        return NextResponse.json(
            { success: false, data: [], total: 0, page: 1, pageSize: 50, totalPages: 1 },
            { status: 404 },
        );
    }

    const result = await queryPublicNames({
        day: 'all',
        gender: 'all',
        initial: letter,
        page: 1,
        limit: 50,
        featuredSeed,
    });

    return NextResponse.json({
        success: true,
        ...result,
    }, {
        headers: publicNameHeaders(filters, result.dataSource, letter),
    });
}
