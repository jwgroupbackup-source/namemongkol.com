import { afterEach, expect, test, vi } from 'vitest';
import { boyNamesCurated } from '@/data/boyNamesCurated';
import { girlNamesCurated } from '@/data/girlNamesCurated';
import { thaksaConfig, type DayKey } from '@/data/thaksa';
import { buildPublicNameCatalog } from './publicNameCatalog';
import { fetchEditorialNames, fetchReviewedNamesDataset, queryPublicNames } from './publicNames';
import { groupReviewedNames, reviewedNameKey } from './reviewedNames';

const state = vi.hoisted(() => ({ generation: 1, range: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({
    unstable_cache: (fn: unknown, keys: string[]) => keys[0] === 'public-names-generation-v2'
        ? async () => ({ id: String(state.generation) }) : fn,
}));
vi.mock('@supabase/supabase-js', () => ({
    createClient: () => ({ from: () => ({ select: () => ({ order: () => ({ range: state.range }) }) }) }),
}));
vi.mock('./reviewedNames', { spy: true });
vi.mock('./publicNameCatalog', { spy: true });

afterEach(() => {
    state.generation++;
    vi.clearAllMocks();
    vi.unstubAllEnvs();
});

const boy = boyNamesCurated[0].name;
const girl = girlNamesCurated[0].name;
const extra = 'ชื่อทดสอบเพิ่มเติม';
function mockRows(hidden = false) {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.invalid');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'test-only');
    const data = [girl, extra, boy, 'ชื่อเฉพาะเพศ'].map(name => ({
        name, meaning_status: 'approved', meaning: 'ตรวจแล้ว',
        gender: name === 'ชื่อเฉพาะเพศ' ? 'male' : 'neutral',
        publication_status: hidden && (name === boy || name === extra) ? 'hidden' : 'published',
    }));
    state.range.mockResolvedValue({ data, count: data.length, error: null });
}

test('birthday lists preserve reviewed order for all eight days without repeated grouping or full search indexing', async () => {
    mockRows();
    const boys = new Set(boyNamesCurated.map(item => reviewedNameKey(item.name)));
    const girls = new Set(girlNamesCurated.map(item => reviewedNameKey(item.name)));
    const days = [undefined, ...(Object.keys(thaksaConfig) as DayKey[])];
    const all = await fetchEditorialNames();
    expect(all.map(item => item.name)).toEqual([girl, boy]);
    for (const [gender, keys] of [['boys', boys], ['girls', girls], [undefined, new Set([...boys, ...girls])]] as const) {
        for (const day of days) {
            expect(await fetchEditorialNames(gender, day)).toEqual(all.filter(item =>
                keys.has(reviewedNameKey(item.name)) && (!day || item.suitableDays.includes(day))));
        }
    }
    expect(buildPublicNameCatalog).not.toHaveBeenCalled();
    const discovery = await queryPublicNames({ reviewedOnly: true, discoveryOnly: true, gender: 'neutral' });
    expect(discovery.data.map(item => item.name)).toEqual([extra]);
    expect(buildPublicNameCatalog).toHaveBeenCalledTimes(1);
    expect(groupReviewedNames).toHaveBeenCalledTimes(1);
    expect(state.range).toHaveBeenCalledTimes(1);
    expect((await fetchReviewedNamesDataset(false)).allNames.map(item => item.name))
        .toEqual([girl, extra, boy, 'ชื่อเฉพาะเพศ']);
});

test('a visibility change immediately replaces warm editorial and discovery groups', async () => {
    mockRows();
    expect((await fetchEditorialNames('boys')).map(item => item.name)).toContain(boy);
    expect((await fetchReviewedNamesDataset(true)).allNames.map(item => item.name)).toEqual([extra]);
    mockRows(true);
    state.generation++;
    expect((await fetchEditorialNames()).map(item => item.name)).toEqual([girl]);
    expect((await fetchEditorialNames('boys')).map(item => item.name)).not.toContain(boy);
    expect((await fetchReviewedNamesDataset(true)).allNames).toEqual([]);
    expect(groupReviewedNames).toHaveBeenCalledTimes(2);
    expect(state.range).toHaveBeenCalledTimes(2);
});
