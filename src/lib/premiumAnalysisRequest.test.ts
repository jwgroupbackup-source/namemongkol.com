import { describe, expect, it } from 'vitest';
import { pendingPremiumAnalysisRequest, premiumAnalysisAttempt, premiumAnalysisRequestSchema, premiumUnavailableMessage, readPremiumResponse } from './premiumAnalysisRequest';

const input = { surname: 'ทดสอบ', birthDate: '2000-01-01', birthTime: '12:00',
    gender: 'male' as const, focus: 'WEALTH' as const, excludedNames: [], isNewBatch: false };
function store() {
    const values = new Map<string, string>();
    return { values, getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => { values.set(key, value); },
        removeItem: (key: string) => { values.delete(key); } };
}
describe('premium purchase request identity', () => {
    it.each(['Action disabled on preview', '<html>Bad Gateway</html>', ''])('does not display raw proxy failures (%s)', async body => {
        await expect(readPremiumResponse(new Response(body, { status: 405 }))).rejects.toThrow(premiumUnavailableMessage);
    });
    it('reports structured API failures and requires a delivered result and balance', async () => {
        await expect(readPremiumResponse(Response.json({ success: false, error: 'เครดิตไม่เพียงพอ' }, { status: 402 })))
            .rejects.toThrow('เครดิตไม่เพียงพอ');
        await expect(readPremiumResponse(Response.json({ success: true, results: [], remainingCredits: 0 })))
            .rejects.toThrow(premiumUnavailableMessage);
        const data = { success: true, results: [{ name: 'ทดสอบ' }], remainingCredits: 0 };
        await expect(readPremiumResponse(Response.json(data))).resolves.toEqual(data);
    });
    it('reuses an unresolved request across retries/reloads without storing personal fields', async () => {
        const storage = store();
        const first = await premiumAnalysisAttempt('owner', input, storage);
        expect(await pendingPremiumAnalysisRequest('owner', input, storage)).toBe(first.requestId);
        expect((await premiumAnalysisAttempt('owner', { ...input }, storage)).requestId).toBe(first.requestId);
        expect(JSON.stringify([...storage.values])).not.toContain(input.surname);
        expect(JSON.stringify([...storage.values])).not.toContain(input.birthDate);
    });
    it('isolates members and new batches, allowing a new confirmed purchase after completion', async () => {
        const storage = store();
        const first = await premiumAnalysisAttempt('owner', input, storage);
        expect((await premiumAnalysisAttempt('other', input, storage)).requestId).not.toBe(first.requestId);
        expect((await premiumAnalysisAttempt('owner', { ...input, excludedNames: ['ชื่อเดิม'], isNewBatch: true }, storage)).requestId).not.toBe(first.requestId);
        first.complete();
        expect(await pendingPremiumAnalysisRequest('owner', input, storage)).toBeNull();
        expect((await premiumAnalysisAttempt('owner', input, storage)).requestId).not.toBe(first.requestId);
    });
    it('fails before purchase when storage cannot preserve a retry identity', async () => {
        const storage = store();
        storage.setItem = () => { throw new Error('blocked'); };
        await expect(premiumAnalysisAttempt('owner', input, storage)).rejects.toThrow('blocked');
    });
    it('rejects impossible dates, prices supplied by clients and oversized batches', () => {
        const requestId = crypto.randomUUID();
        expect(premiumAnalysisRequestSchema.safeParse({ requestId, input: { ...input, birthDate: '2026-02-31' } }).success).toBe(false);
        expect(premiumAnalysisRequestSchema.safeParse({ requestId, input, cost: 0 }).success).toBe(false);
        expect(premiumAnalysisRequestSchema.safeParse({ requestId, input: { ...input, excludedNames: Array(2001).fill('ชื่อ') } }).success).toBe(false);
    });
});
