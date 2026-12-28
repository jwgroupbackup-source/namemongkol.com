import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

export async function createClient() {
    const cookieStore = await cookies()

    return createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://dummy.supabase.co',
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'dummy_anon_key',
        {
            cookies: {
                // Supabase may split a session across several cookies.
                getAll: () => cookieStore.getAll(),
                setAll(changes) {
                    try {
                        changes.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
                    } catch {
                        // Server Components have a read-only cookie store. The proxy
                        // persists session refreshes on protected pages.
                    }
                },
            },
        }
    )
}
