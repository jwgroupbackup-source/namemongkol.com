import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const { range, eq, byName } = vi.hoisted(() => ({ range: vi.fn(), eq: vi.fn(), byName: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({
    from: () => ({ select: () => ({ eq, in: byName }) }),
}) }));
import { getWithdrawnNames } from './nameVisibility';
import { fetchMeaningSeedNames } from './publicNames';

beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test');
    eq.mockReturnValue({ order: () => ({ range }) });
});
afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });

it('loads only hidden names on every page and normalizes invisible characters', async () => {
    range.mockResolvedValueOnce({ data: Array.from({ length: 1000 }, (_, i) => ({ name: 'ชื่อ' + i })) })
        .mockResolvedValueOnce({ data: [{ name: ' ธน\u200Bกร ' }] });
    const hidden = await getWithdrawnNames();
    expect(eq).toHaveBeenCalledWith('publication_status', 'hidden');
    expect(range).toHaveBeenLastCalledWith(1000, 1999);
    expect(hidden.size).toBe(1001);
    expect(hidden.has('ธนกร')).toBe(true);
});

it('never treats missing visibility as permission to republish a withdrawn row', async () => {
    range.mockResolvedValueOnce({ data: null, error: { message: 'offline' } });
    await expect(getWithdrawnNames()).rejects.toThrow('Cannot verify withdrawn names');
});

it('only accepts the specific missing publication column on a legacy installation', async () => {
    range.mockResolvedValueOnce({ error: { code: '42703', message: 'column auspicious_names.publication_status does not exist' } });
    expect((await getWithdrawnNames()).size).toBe(0);
    range.mockResolvedValueOnce({ error: { code: '42501', message: 'permission denied on publication_status' } });
    await expect(getWithdrawnNames()).rejects.toThrow('Cannot verify withdrawn names');
    range.mockResolvedValueOnce({ error: { code: '42703', message: 'column name does not exist' } });
    await expect(getWithdrawnNames()).rejects.toThrow('Cannot verify withdrawn names');
});

it('queries only bounded editorial names and does not revive hidden additions', async () => {
    byName.mockResolvedValueOnce({ data: [
        { name: 'ธนกร', publication_status: 'published', meaning_status: 'approved', meaning: 'ผู้สร้างทรัพย์' },
        { name: 'ชิณคิณา', publication_status: 'hidden' },
    ] });
    const seeds = ['ธนกร', 'ชิณคิณา'];
    const result = await fetchMeaningSeedNames(seeds);
    expect(byName).toHaveBeenCalledWith('name', seeds);
    expect(result.map(r => r.name)).toEqual(['ธนกร']);
    expect(range).not.toHaveBeenCalled();
});
