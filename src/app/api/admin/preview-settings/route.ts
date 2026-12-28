import { NextResponse } from 'next/server';
import { requireAdminRead } from '@/lib/adminRead';
import { adminSettingsKeys } from '@/lib/adminSettingsKeys';

export const dynamic = 'force-dynamic';

export async function GET() {
    if (process.env.NEXT_PUBLIC_CF_PREVIEW !== '1') return new NextResponse(null, { status: 404 });
    const { supabase, denied } = await requireAdminRead();
    if (denied) return denied;
    const { data, error } = await supabase.from('app_settings').select('key, value').in('key', adminSettingsKeys);
    if (error) return NextResponse.json({ error: 'Settings unavailable' }, { status: 500 });
    return NextResponse.json({ data }, { headers: { 'Cache-Control': 'private, no-store' } });
}
