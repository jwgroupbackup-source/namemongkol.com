import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET } from './route';

const createClient = vi.hoisted(() => vi.fn());
vi.mock('@supabase/supabase-js', () => ({ createClient }));

afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetAllMocks();
});

describe('public preview wallpaper catalog', () => {
    it('uses anonymous access, explicit public fields and a short CDN cache', async () => {
        vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.invalid');
        vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon');
        const order = vi.fn().mockResolvedValue({ data: [{ id: 8, premium: true }], error: null });
        const select = vi.fn().mockReturnValue({ order });
        const from = vi.fn().mockReturnValue({ select });
        createClient.mockReturnValue({ from });

        const response = await GET();
        expect(createClient).toHaveBeenCalledWith('https://example.invalid', 'anon', expect.anything());
        expect(from).toHaveBeenCalledExactlyOnceWith('wallpapers');
        expect(select).toHaveBeenCalledExactlyOnceWith('id, name, image, day, tags, premium, downloads, description');
        expect(order).toHaveBeenCalledWith('id', { ascending: true });
        expect(response.headers.get('cache-control')).toContain('s-maxage=300');
        expect(await response.json()).toEqual({ data: [{ id: 8, premium: true }] });
    });

    it('does not fall back to privileged access when the anonymous key is missing', async () => {
        vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '');
        vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'not-for-public-reads');
        expect((await GET()).status).toBe(503);
        expect(createClient).not.toHaveBeenCalled();
    });
});
