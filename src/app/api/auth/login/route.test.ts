import { NextRequest } from 'next/server';
import { afterEach, expect, it, vi } from 'vitest';
import { POST } from './route';

const auth = vi.hoisted(() => ({ client: vi.fn(), signInWithPassword: vi.fn() }));
vi.mock('@supabase/supabase-js', () => ({ createClient: auth.client }));

afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
});

it('returns a non-cacheable session from the publishable client even when server credentials exist', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.test');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'public-test');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'server-test');
    vi.spyOn(console, 'log').mockImplementation(() => {});
    auth.client.mockReturnValue({ auth });
    auth.signInWithPassword.mockResolvedValue({
        data: { session: { access_token: 'test' }, user: { id: 'test-member', email: 'member@example.test' } },
        error: null,
    });
    const res = await POST(new NextRequest('https://worker.test/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'member@example.test', password: 'mock' }),
    }));
    expect(auth.client).toHaveBeenCalledWith('https://project.test', 'public-test',
        { auth: { autoRefreshToken: false, persistSession: false } });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('private, no-store');
    expect(await res.json()).toMatchObject({ session: { access_token: 'test' }, user: { id: 'test-member' } });
});
