import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

/** Uses the caller's session and RLS, never a privileged Supabase key. */
export async function createAuthedClient() {
    const cookieStore = await cookies();
    return createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
            cookies: {
                getAll: () => cookieStore.getAll(),
                setAll(changes) {
                    changes.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
                },
            },
        }
    );
}

// Authenticate every data request independently of page access and middleware.
export async function requireAdminRead() {
    const supabase = await createAuthedClient();
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) return { denied: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };

    const profile = await supabase.from('user_profiles').select('role').eq('id', user.id).single();
    if (profile.error || profile.data?.role !== 'admin') {
        return { denied: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) };
    }
    return { supabase };
}
