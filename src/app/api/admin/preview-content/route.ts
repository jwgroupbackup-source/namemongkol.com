import { requireAdminRead } from '@/lib/adminRead';

export const dynamic = 'force-dynamic';

// Browser access to Supabase stays restricted. Read only columns shown on
// each list, under the caller's role, without a privileged database client.
export async function GET(request: Request) {
    if (process.env.NEXT_PUBLIC_CF_PREVIEW !== '1') return new Response(null, { status: 404 });
    const { supabase, denied } = await requireAdminRead();
    if (denied) return denied;
    const headers = { 'Cache-Control': 'private, no-store' };
    const view = new URL(request.url).searchParams.get('view');
    let result;
    switch (view) {
        case 'articles':
            result = await supabase.from('articles').select('id,title,slug,category,date,cover_image')
                .order('date', { ascending: false });
            break;
        case 'wallpapers':
            result = await supabase.from('wallpapers').select('id,name,day,tags,image,premium').order('id');
            break;
        case 'phone-meanings':
            result = await supabase.from('phone_pair_meanings').select('pair,grade,title,description,tags').order('pair');
            break;
        default:
            return Response.json({ success: false }, { status: 400, headers });
    }
    if (result.error) return Response.json({ success: false }, { status: 503, headers });
    return Response.json({ success: true, data: result.data }, { headers });
}
