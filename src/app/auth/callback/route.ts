import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { authPagePath, previewReturnCookie, safeAuthRedirect, usesExactAuthCallback } from '@/lib/authRedirect';

function redirect(target: URL | string) {
    return NextResponse.redirect(target, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function GET(request: Request) {
    const { searchParams, origin } = new URL(request.url);
    const code = searchParams.get('code');
    const cookieStore = await cookies();
    const exact = usesExactAuthCallback();
    const next = safeAuthRedirect(exact ? cookieStore.get(previewReturnCookie)?.value : searchParams.get('next'));
    if (exact && cookieStore.has(previewReturnCookie)) {
        cookieStore.set(previewReturnCookie, '', { path: '/', secure: true, sameSite: 'lax', maxAge: 0 });
    }

    if (code) {
        const supabase = createServerClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
            {
                cookies: {
                    getAll() {
                        return cookieStore.getAll();
                    },
                    setAll(cookiesToSet) {
                        cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
                    },
                },
            }
        );

        const { error } = await supabase.auth.exchangeCodeForSession(code);

        if (!error) {
            return redirect(`${origin}${next}`);
        }
    }

    // Return the user to an error page with instructions
    const login = new URL(authPagePath('/login', next), origin);
    login.searchParams.set('error', 'authentication_failed');
    return redirect(login);
}
