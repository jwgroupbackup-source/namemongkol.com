import { beforeEach, describe, expect, it, vi } from 'vitest';

const database = vi.hoisted(() => ({
    rows: {} as Record<string, Record<string, unknown>[]>,
    errors: {} as Record<string, { message: string }>,
    insert: vi.fn(),
    from: vi.fn(),
}));

vi.mock('@/utils/supabase', () => ({ supabase: { from: database.from } }));
import { saveAnalysisResult, type SaveAnalysisParams } from './analysisService';

const params: SaveAnalysisParams = {
    name: 'กฐิน', surname: '', day: 'sunday', nameScore: 19, surnameScore: 0, totalScore: 19,
};

beforeEach(() => {
    database.rows = { auspicious_names: [], premium_names: [], analysis_results: [] };
    database.errors = {};
    database.insert.mockReset();
    database.from.mockReset().mockImplementation((table: string) => {
        const filters: Record<string, unknown> = {};
        let limit = Infinity;
        return {
            select() { return this; },
            eq(key: string, value: unknown) { filters[key] = value; return this; },
            limit(value: number) { limit = value; return this; },
            async maybeSingle() {
                if (database.errors[table]) return { data: null, error: database.errors[table] };
                const rows = database.rows[table].filter(row => Object.entries(filters).every(([key, value]) => row[key] === value)).slice(0, limit);
                return rows.length > 1
                    ? { data: null, error: { message: 'Multiple rows returned' } }
                    : { data: rows[0] ?? null, error: null };
            },
            insert(rows: Record<string, unknown>[]) {
                database.insert(table, rows);
                database.rows[table].push(...rows);
                return { select: async () => ({ data: rows, error: null }) };
            },
        };
    });
});

describe('analysis result collection', () => {
    it('skips names selected from static catalogs without querying or writing', async () => {
        expect((await saveAnalysisResult({ ...params, catalogName: params.name, surname: 'ใจดี', day: 'friday' })).status).toBe('skipped');
        expect(database.from).not.toHaveBeenCalled();
    });

    it('recognizes a selected catalog name containing invisible characters', async () => {
        expect((await saveAnalysisResult({ ...params, name: 'ณัฐพล', catalogName: 'ณัฐพล\u200B' })).status).toBe('skipped');
        expect(database.from).not.toHaveBeenCalled();
    });

    it('still collects a new name after the user edits the catalog selection', async () => {
        expect((await saveAnalysisResult({ ...params, name: 'ชื่อใหม่', catalogName: params.name })).status).toBe('success');
        expect(database.insert).toHaveBeenCalledTimes(1);
    });

    it.each(['auspicious_names', 'premium_names'])('does not collect a name already in %s, even with another surname and day', async table => {
        database.rows[table] = [{ id: 'catalog-name', name: params.name }];
        const result = await saveAnalysisResult({ ...params, surname: 'ใจดี', day: 'friday' });
        expect(result.status).toBe('skipped');
        expect(database.insert).not.toHaveBeenCalled();
        expect(database.from).not.toHaveBeenCalledWith('analysis_results');
    });

    it('does not add another row when multiple legacy results match', async () => {
        database.rows.analysis_results = [1, 2].map(id => ({ id, name: params.name, surname: '' }));
        expect((await saveAnalysisResult(params)).status).toBe('skipped');
        expect(database.insert).not.toHaveBeenCalled();
    });

    it('collects a new name once and preserves its analysis values', async () => {
        expect((await saveAnalysisResult(params)).status).toBe('success');
        expect(database.insert).toHaveBeenCalledWith('analysis_results', [{
            name: params.name, surname: '', day: 'sunday', name_score: 19, surname_score: 0, total_score: 19,
        }]);
        expect((await saveAnalysisResult(params)).status).toBe('skipped');
        expect(database.insert).toHaveBeenCalledTimes(1);
    });

    it('recognizes catalog names with surrounding spaces and invisible characters', async () => {
        database.rows.auspicious_names = [{ id: 'catalog-name', name: params.name }];
        expect((await saveAnalysisResult({ ...params, name: ` \uFEFFก\u200Bฐิน ` })).status).toBe('skipped');
        expect(database.insert).not.toHaveBeenCalled();
    });

    it.each(['auspicious_names', 'premium_names', 'analysis_results'])('does not write when the %s existence check fails, and allows retry', async table => {
        const error = { message: 'Lookup unavailable' };
        database.errors[table] = error;
        await expect(saveAnalysisResult(params)).rejects.toEqual(error);
        expect(database.insert).not.toHaveBeenCalled();
        delete database.errors[table];
        expect((await saveAnalysisResult(params)).status).toBe('success');
    });

    it('shares concurrent save requests instead of inserting twice', async () => {
        const results = await Promise.all([saveAnalysisResult(params), saveAnalysisResult(params)]);
        expect(results.every(result => result.status === 'success')).toBe(true);
        expect(database.insert).toHaveBeenCalledTimes(1);
    });

    it('ignores an empty name without accessing the database', async () => {
        expect((await saveAnalysisResult({ ...params, name: ' \u200B ' })).status).toBe('skipped');
        expect(database.from).not.toHaveBeenCalled();
    });
});
