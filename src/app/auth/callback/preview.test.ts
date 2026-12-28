import { afterEach, expect, it, vi } from 'vitest';
import { oauthCallbackUrl, previewReturnCookie } from '@/lib/authRedirect';
import { GET } from './route';

const jar = vi.hoisted(() => new Map<string, string>());
vi.mock('next/headers', () => ({
    cookies: async () => ({
        has: (name: string) => jar.has(name),
        get: (name: string) => ({ value: jar.get(name) }),
        getAll: () => Array.from(jar, ([name, value]) => ({ name, value })),
        set: (name: string, value: string) => jar.set(name, value),
    }),
}));

afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    jar.clear();
});

it('uses the exact allowlisted callback and keeps the PKCE session on the preview', async () => {
    const origin = 'https://preview.test';
    vi.stubEnv('NEXT_PUBLIC_CF_PREVIEW', '1');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://preview.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'test-publishable');
    const doc = { cookie: '' };
    vi.stubGlobal('window', { location: { origin } });
    vi.stubGlobal('document', doc);
    const next = '/search?q=test&day=monday';
    const callback = oauthCallbackUrl(next);
    expect(callback).toBe(origin + '/auth/callback');
    expect(doc.cookie).toContain(`${previewReturnCookie}=${encodeURIComponent(next)};`);
    expect(doc.cookie).toContain('Secure; SameSite=Lax');
    vi.unstubAllGlobals();
    jar.set(previewReturnCookie, next);
    jar.set('sb-preview-auth-token-code-verifier', 'test-verifier');
    const exchange = vi.fn(async () => Response.json({
        access_token: 'test-token', refresh_token: 'test-refresh', expires_in: 3600,
        token_type: 'bearer', user: { id: 'test-user' },
    }));
    vi.stubGlobal('fetch', exchange);
    const result = await GET(new Request(callback + '?code=test-code'));
    expect(result.headers.get('location')).toBe(origin + next);
    expect(exchange).toHaveBeenCalledWith(expect.stringContaining('/auth/v1/token?grant_type=pkce'),
        expect.objectContaining({ body: expect.stringContaining('test-verifier') }));
    expect(jar.get(previewReturnCookie)).toBe('');
    expect(jar.get('sb-preview-auth-token')).toBeTruthy();
});

it.each(['//other.test', '/admin/slips', '/topup', '/a/..//other.test'])('rejects preview destinations like %s', async next => {
    vi.stubEnv('NEXT_PUBLIC_CF_PREVIEW', '1');
    jar.set(previewReturnCookie, next);
    const result = await GET(new Request('https://preview.test/auth/callback?error=cancelled'));
    const location = new URL(result.headers.get('location')!);
    expect(location.pathname).toBe('/login');
    expect(location.searchParams.get('redirect')).toBe('/');
});
