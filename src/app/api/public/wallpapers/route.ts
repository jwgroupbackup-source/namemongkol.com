import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

// Same anonymous read as the gallery. Do not expose a general PostgREST proxy
// or use the service role for this public endpoint.
export async function GET() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return Response.json({ data: [] }, { status: 503 });
    const supabase = createClient(url, key, {
        auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await supabase
        .from('wallpapers')
        .select('id, name, image, day, tags, premium, downloads, description')
        .order('id', { ascending: true });
    if (error) return Response.json({ data: [] }, { status: 503 });
    return Response.json({ data }, { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=60' } });
}
