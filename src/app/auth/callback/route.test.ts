import { beforeEach, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({ exchange: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [], set: vi.fn() }) }));
vi.mock('@supabase/ssr', () => ({ createServerClient: () => ({ auth: { exchangeCodeForSession: state.exchange } }) }));
import { GET } from './route';

beforeEach(() => { state.exchange.mockReset().mockResolvedValue({ error: null }); });
it('preserves the selected image and resume marker after OAuth', async () => {
    const next = '/wallpapers/day/monday?id=2&resumeDownload=attempt-123';
    const response = await GET(new Request(`https://namemongkol.test/auth/callback?${new URLSearchParams({ code: 'code', next })}`));
    expect(response.headers.get('Location')).toBe(`https://namemongkol.test${next}`);
    expect(state.exchange).toHaveBeenCalledWith('code');
});
it('keeps the return destination when the provider fails or is cancelled', async () => {
    state.exchange.mockResolvedValue({ error: { message: 'Cancelled' } });
    const next = '/wallpapers/day/monday?id=2&resumeDownload=attempt-123';
    for (const code of ['code', '']) {
        const response = await GET(new Request(`https://namemongkol.test/auth/callback?${new URLSearchParams({ code, next })}`));
        const location = new URL(response.headers.get('Location')!);
        expect(location.pathname).toBe('/login');
        expect(location.searchParams.get('redirect')).toBe(next);
        expect(location.searchParams.get('error')).toBe('authentication_failed');
    }
});
it('rejects external OAuth return paths', async () => {
    const response = await GET(new Request('https://namemongkol.test/auth/callback?code=code&next=%2F%2Fevil.test'));
    expect(response.headers.get('Location')).toBe('https://namemongkol.test/');
});
