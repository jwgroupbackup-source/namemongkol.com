import { NextResponse } from 'next/server';
import { getPublishedArticles } from '@/lib/publishedArticles';

const HOME_SECTIONS_REVALIDATE_SECONDS = 3600;

export const revalidate = 3600;

const emptyHomeSections = {
    articles: [],
};

export async function GET() {
    try {
        const published = await getPublishedArticles();
        const articles = published.slice(0, 3).map(({ id, slug, title, excerpt, coverImage, date, author, category }) => ({
            id, slug, title, excerpt, cover_image: coverImage, date, author, category,
        }));

        return NextResponse.json(
            {
                success: true,
                data: { articles },
            },
            {
                headers: {
                    'Cache-Control': `public, s-maxage=${HOME_SECTIONS_REVALIDATE_SECONDS}, stale-while-revalidate=86400`,
                },
            },
        );
    } catch {
        return NextResponse.json(
            {
                success: false,
                data: emptyHomeSections,
            },
            { status: 500 },
        );
    }
}
