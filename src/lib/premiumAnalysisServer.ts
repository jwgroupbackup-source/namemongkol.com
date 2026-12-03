import { createHash, randomBytes } from 'node:crypto';
import { fetchPublicPremiumNameDetails } from './premiumNameDetails';
import { buildPremiumNameCatalog } from './premiumNameCatalog';
import { generatePremiumNames, getAstrologicalDay } from '@/utils/premiumAnalysisUtils';
import { commerceService } from './commerceServer';
import { commerceContextSchema, type CommerceContext, type PremiumInput } from './commerce';

export function draftTokenHash(token: string) { return createHash('sha256').update(token).digest('hex'); }

export function premiumDay(input: PremiumInput) {
    if (!input.birthDate) return input.day;
    const [year, month, day] = input.birthDate.split('-').map(Number);
    return getAstrologicalDay(new Date(year, month - 1, day, 12), input.birthTime ?? '12:00');
}

const previewRates = new Map<string, { count: number; expires: number }>();
export function previewRateAllowed(request: Request) {
    const key = createHash('sha256').update(request.headers.get('x-forwarded-for')?.split(',')[0] ?? 'local').digest('hex');
    const now = Date.now(), current = previewRates.get(key);
    if (current && current.expires > now) { current.count++; return current.count <= 15; }
    if (previewRates.size >= 1000) {
        for (const [id, entry] of previewRates) if (entry.expires <= now) previewRates.delete(id);
        if (previewRates.size >= 1000) previewRates.delete(previewRates.keys().next().value!);
    }
    previewRates.set(key, { count: 1, expires: now + 60_000 });
    return true;
}

export async function createPremiumPreview(input: PremiumInput, context: CommerceContext, userId: string | null, isTest: boolean) {
    const catalog = buildPremiumNameCatalog(await fetchPublicPremiumNameDetails());
    const filtered = input.gender === 'all' ? catalog : catalog.filter(name => name.gender === input.gender || name.gender === 'neutral');
    const day = premiumDay(input);
    const results = generatePremiumNames(input.surname, day, input.focus, 20, input.excludedNames, filtered);
    if (!results.length) return null;
    const token = randomBytes(32).toString('hex');
    const safeContext = { ...commerceContextSchema.parse(context), segment: input.segment };
    const { data, error } = await commerceService().from('premium_analysis_drafts').insert({
        token_hash: draftTokenHash(token), input: { ...input, astDay: day }, snapshot: results,
        context: safeContext, is_test: isTest,
    }).select('id,expires_at').single();
    if (error || !data) throw new Error('ไม่สามารถเก็บชุดตัวอย่างได้ กรุณาลองใหม่');
    // This is a server observation; the response never includes hidden names.
    const { error: eventError } = await commerceService().from('user_action_events').insert({
        event_name: 'view', button_key: 'funnel.naming.preview_success', page_path: '/premium-analysis',
        user_id: userId, session_id: safeContext.session_id ?? null,
        metadata: { ...safeContext, draft_id: data.id, total: results.length, is_test: isTest, server_verified: true },
    });
    if (eventError) console.error('[premium-preview] analytics unavailable');
    return { draftId: data.id, token, expiresAt: data.expires_at, preview: results.slice(0, 3), total: results.length, day, input, cost: 30 };
}
