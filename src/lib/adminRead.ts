import { NextResponse } from 'next/server';
import { createAuthedClient } from './sessionClient';

// Authenticate every data request independently of page access and middleware.
export async function requireAdminRead() {
    const supabase = await createAuthedClient();
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user || user.is_anonymous) return { denied: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };

    const profile = await supabase.from('user_profiles').select('role').eq('id', user.id).single();
    if (profile.error || profile.data?.role !== 'admin') {
        return { denied: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) };
    }
    return { supabase };
}
