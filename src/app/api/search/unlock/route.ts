import { z } from 'zod';
import { thaksaConfig, type DayKey } from '@/data/thaksa';
import { createAuthedClient } from '@/lib/sessionClient';
import { availableSearchCredits, SEARCH_UNLOCK_COST, SEARCH_UNLOCK_COUNT } from '@/lib/searchPurchase';

const day = z.custom<DayKey>(key => typeof key === 'string' && Object.hasOwn(thaksaConfig, key));
const purchase = z.object({
    confirmedCost: z.literal(SEARCH_UNLOCK_COST),
    expectedUser: z.string().uuid(),
    expectedBalance: z.number().int().nonnegative(),
    selectedDay: z.union([z.literal('all'), day]),
    selectedGender: z.enum(['all', 'male', 'female', 'neutral']),
    selectedLetter: z.string().regex(/^(all|[ก-ฮ])$/),
    names: z.array(z.object({
        name: z.string().trim().min(1).max(100),
        numerology: z.number().finite(),
        suitableDays: z.array(day).max(Object.keys(thaksaConfig).length),
    }).strict()).min(1).max(SEARCH_UNLOCK_COUNT).refine(
        rows => new Set(rows.map(row => row.name.normalize())).size === rows.length
    ),
}).strict();

function reply(status: number, payload: Record<string, unknown>) {
    return Response.json(payload, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: Request) {
    if (process.env.NEXT_PUBLIC_CF_PREVIEW !== '1') return reply(404, { code: 'DISABLED' });
    if (request.headers.get('origin') !== new URL(request.url).origin ||
        !/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) {
        return reply(403, { code: 'INVALID_ORIGIN' });
    }
    const parsed = purchase.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return reply(400, { code: 'INVALID_PURCHASE' });
    const { expectedUser, expectedBalance, names, selectedDay, selectedGender, selectedLetter } = parsed.data;

    const client = await createAuthedClient();
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user || user.id !== expectedUser) return reply(401, { code: 'SESSION_CHANGED' });
    if (user.app_metadata?.nm_preview_tester !== true) {
        return reply(403, { code: 'TEST_ACCOUNT_REQUIRED', error: 'เว็บทดลองหักเครดิตได้เฉพาะบัญชีทดสอบ' });
    }
    const { data: profile, error } = await client.from('user_profiles')
        .select('tier, credits, welcome_credits, welcome_credits_granted_at').eq('id', user.id).single();
    if (error || !profile) return reply(503, { code: 'PROFILE_UNAVAILABLE' });
    const balance = availableSearchCredits(profile);
    if (balance < SEARCH_UNLOCK_COST) return reply(409, { code: 'INSUFFICIENT_CREDITS' });
    if (balance !== expectedBalance) return reply(409, { code: 'BALANCE_CHANGED' });

    // The same RPC used by the main site locks the profile and checks funds again.
    // It charges auth.uid() only. Never retry a charge after an ambiguous response.
    const charge = await client.rpc('deduct_credits', { amount: SEARCH_UNLOCK_COST });
    if (charge.error) {
        return charge.error.message === 'Insufficient credits'
            ? reply(409, { code: 'INSUFFICIENT_CREDITS' })
            : reply(502, { code: 'CHARGE_UNCONFIRMED' });
    }

    // A history failure must not turn a completed purchase into a second charge.
    let historyFailed = false;
    if (['pro', 'vvip'].includes(profile.tier?.toLowerCase())) {
        try {
            const history = await client.from('analysis_history').insert({
                user_id: user.id,
                type: 'name_search',
                input_data: { selectedDay, selectedGender, selectedLetter, unlockedCount: names.length },
                result_data: names.map(item => ({
                    name: item.name,
                    totalScore: item.numerology,
                    suitableDays: item.suitableDays.map(key => thaksaConfig[key].name),
                })),
            });
            historyFailed = Boolean(history.error);
        } catch { historyFailed = true; }
    }
    return reply(200, { success: true, charged: SEARCH_UNLOCK_COST, historyFailed });
}
