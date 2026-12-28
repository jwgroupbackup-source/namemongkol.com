import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { authPagePath } from '@/lib/authRedirect';
import { restrictedAdminReport } from '@/lib/cloudflareAccess';
import { NextResponse, type NextRequest } from 'next/server';

// Simple in-memory rate limiting for proxy
// Note: This is reset on server restart. For production with multiple instances, use Redis.
const rateLimitStore = new Map<string, { count: number; resetTime: number }>();

function getClientIp(request: NextRequest): string {
    const forwarded = request.headers.get('x-forwarded-for');
    const realIp = request.headers.get('x-real-ip');
    const cfIp = request.headers.get('cf-connecting-ip');

    if (cfIp) return cfIp;
    if (forwarded) return forwarded.split(',')[0].trim();
    if (realIp) return realIp;
    return 'unknown';
}

function checkProxyRateLimit(
    key: string,
    maxRequests: number,
    windowMs: number
): { allowed: boolean; remaining: number; resetTime: number } {
    const now = Date.now();
    const entry = rateLimitStore.get(key);

    // Cleanup old entries periodically (1% chance per request)
    if (Math.random() < 0.01) {
        for (const [k, v] of rateLimitStore.entries()) {
            if (now > v.resetTime) rateLimitStore.delete(k);
        }
    }

    if (!entry || now > entry.resetTime) {
        rateLimitStore.set(key, { count: 1, resetTime: now + windowMs });
        return { allowed: true, remaining: maxRequests - 1, resetTime: now + windowMs };
    }

    if (entry.count >= maxRequests) {
        return { allowed: false, remaining: 0, resetTime: entry.resetTime };
    }

    entry.count++;
    return { allowed: true, remaining: maxRequests - entry.count, resetTime: entry.resetTime };
}

export async function proxy(request: NextRequest) {
    const { pathname } = request.nextUrl;
    const ip = getClientIp(request);

    // Rate limit for auth API endpoints
    if (pathname.startsWith('/api/auth')) {
        const key = `proxy:auth:${ip}`;
        const { allowed, resetTime } = checkProxyRateLimit(key, 30, 60 * 1000); // 30 req/min

        if (!allowed) {
            const retryAfter = Math.ceil((resetTime - Date.now()) / 1000);
            return NextResponse.json(
                { error: 'คำขอมากเกินไป กรุณารอสักครู่', code: 'RATE_LIMITED' },
                {
                    status: 429,
                    headers: {
                        'Retry-After': retryAfter.toString(),
                        'X-RateLimit-Remaining': '0',
                    }
                }
            );
        }
    }

    // Stricter rate limit for login endpoint specifically
    if (pathname === '/api/auth/login' && request.method === 'POST') {
        const key = `proxy:login:${ip}`;
        const { allowed, remaining } = checkProxyRateLimit(key, 10, 5 * 60 * 1000); // 10 req/5min

        if (!allowed) {
            return NextResponse.json(
                { error: 'พยายามเข้าสู่ระบบมากเกินไป กรุณารอ 5 นาที', code: 'LOGIN_RATE_LIMITED' },
                { status: 429 }
            );
        }

        // Add rate limit headers
        const response = NextResponse.next();
        response.headers.set('X-RateLimit-Remaining', remaining.toString());
        return response;
    }

    if (pathname.startsWith('/api/auth')) {
        return NextResponse.next({
            request: {
                headers: request.headers,
            },
        });
    }

    // Offline name imports have no member session. This exact POST checks the
    // configured revalidation secret in its route before invalidating any data.
    if (process.env.NEXT_PUBLIC_CF_STAGING !== '1' && process.env.NEXT_PUBLIC_CF_PREVIEW !== '1'
        && pathname === '/api/admin/revalidate-public-names'
        && request.method === 'POST' && request.headers.has('x-revalidate-secret') && !request.headers.has('next-action')) {
        return NextResponse.next();
    }

    const pendingCookies: { name: string; value: string; options: CookieOptions }[] = [];
    const finish = (response: NextResponse) => {
        response.headers.set('Cache-Control', 'private, no-store');
        for (const { name, value, options } of pendingCookies) {
            response.cookies.set(name, value, options);
        }
        return response;
    };

    const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
            cookies: {
                getAll() {
                    return request.cookies.getAll();
                },
                setAll(changes) {
                    changes.forEach(({ name, value }) => request.cookies.set(name, value));
                    pendingCookies.push(...changes);
                },
            },
        }
    );

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    // Vinext may pass the App Router transport suffix to the proxy.
    const page = pathname.replace(/(?:\.segments\/.+\.segment\.rsc|\.rsc)$/, '');
    const adminApi = /^\/api\/admin(?:\/|$)/i.test(page);
    const adminPage = /^\/admin(?:\/|$)/i.test(page);
    if (authError || !user || user.is_anonymous) {
        if (adminApi) return finish(NextResponse.json({ error: 'Unauthorized' }, { status: 401 }));
        const login = authPagePath('/login', page);
        return finish(NextResponse.redirect(new URL(login, request.url)));
    }

    if (adminApi || adminPage) {
        const { data, error } = await supabase.from('user_profiles').select('role').eq('id', user.id).single();
        if (error || data?.role !== 'admin') {
            if (adminApi) return finish(NextResponse.json({ error: 'Forbidden' }, { status: 403 }));
            return finish(new NextResponse('หน้านี้สำหรับผู้ดูแลระบบเท่านั้น', {
                status: 403,
                headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            }));
        }
        if (restrictedAdminReport(page)) {
            const message = 'รายงานนี้ต้องใช้สิทธิ์ฝั่งเซิร์ฟเวอร์ที่ยังไม่เปิดให้ใช้งานบนเว็บทดลอง';
            if (adminApi) return finish(NextResponse.json({ success: false, error: message }, { status: 403 }));
            return finish(new NextResponse(message, {
                status: 403,
                headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            }));
        }
    }

    return finish(NextResponse.next({ request: { headers: request.headers } }));
}

export const config = {
    matcher: [
        '/admin/:path*',
        '/api/admin/:path*',
        '/topup/:path*',
        '/history/:path*',
        '/profile/:path*',
        '/api/auth/:path*',
    ],
};
