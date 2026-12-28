import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { authPagePath, previewReturnCookie, safeAuthRedirect } from '@/lib/authRedirect';

export async function GET(request: Request) {
    const { searchParams, origin } = new URL(request.url);
    const code = searchParams.get('code');
    const cookieStore = await cookies();
    const preview = process.env.NEXT_PUBLIC_CF_PREVIEW === '1';
    const next = safeAuthRedirect(preview ? cookieStore.get(previewReturnCookie)?.value : searchParams.get('next'));
    if (preview && cookieStore.has(previewReturnCookie)) {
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
                        try {
                            cookiesToSet.forEach(({ name, value, options }) =>
                                cookieStore.set(name, value, options)
                            );
                        } catch {
                            // The `setAll` method was called from a Server Component.
                            // This can be ignored if you have middleware refreshing
                            // user sessions.
                        }
                    },
                },
            }
        );

        const { error } = await supabase.auth.exchangeCodeForSession(code);

        if (!error) {
            return NextResponse.redirect(`${origin}${next}`);
        }
    }

    // Return the user to an error page with instructions
    const login = new URL(authPagePath('/login', next), origin);
    login.searchParams.set('error', 'authentication_failed');
    return NextResponse.redirect(login);
}
