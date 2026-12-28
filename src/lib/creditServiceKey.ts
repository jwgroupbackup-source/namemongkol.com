import 'server-only';

// Server routes only. Keep the Worker binding out of process.env so unrelated
// routes cannot inherit the service role from a global Supabase client.
export async function creditServiceKey(): Promise<string | undefined> {
    if (process.env.NEXT_PUBLIC_CF_PREVIEW !== '1' && process.env.NEXT_PUBLIC_CF_STAGING !== '1') {
        return process.env.SUPABASE_SERVICE_ROLE_KEY;
    }
    const { env } = await import('cloudflare:workers');
    return env.NM_PREMIUM_SUPABASE_SECRET || undefined;
}
