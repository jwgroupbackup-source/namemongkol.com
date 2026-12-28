import 'server-only';

// A staging admin can use only their authenticated session and RLS. The
// dedicated credit binding is deliberately never a fallback for admin calls.
export async function adminServiceKey(): Promise<string | undefined> {
    if (process.env.NEXT_PUBLIC_CF_STAGING === '1' || process.env.NEXT_PUBLIC_CF_PREVIEW === '1') return;
    return process.env.SUPABASE_SERVICE_ROLE_KEY;
}
