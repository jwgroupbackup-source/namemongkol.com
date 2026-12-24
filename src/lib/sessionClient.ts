import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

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
