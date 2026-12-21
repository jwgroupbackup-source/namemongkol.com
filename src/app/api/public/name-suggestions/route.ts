import { NextRequest, NextResponse } from 'next/server';
import { fetchPublicNamesWithSource } from '@/lib/publicNames';
import { selectNameSuggestions } from '@/lib/nameSuggestions';

export async function GET(request: NextRequest) {
  const query = (request.nextUrl.searchParams.get('q') ?? '').trim();
  if (query.length > 100) return NextResponse.json({ success: false, data: [] }, { status: 400 });
  if (query.length < 2) return NextResponse.json({ success: true, data: [] });
  try {
    const { allNames, dataSource } = await fetchPublicNamesWithSource(false);
    return NextResponse.json({ success: true, data: selectNameSuggestions(allNames, query) }, {
      headers: dataSource === 'database'
        ? { 'Cache-Control': 'public, max-age=0, s-maxage=600, stale-while-revalidate=60', 'Vercel-Cache-Tag': 'public-names' }
        : { 'Cache-Control': 'no-store' },
    });
  } catch {
    return NextResponse.json({ success: false, data: [] }, { status: 503 });
  }
}
