import { usesWorkerCredits } from '@/lib/cloudflareAccess';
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

// Reject overlapping requests in this Worker isolate before checking the
// balance. This does not replace database-level idempotency across isolates.
const activeUnlocks = new Set<string>();

export async function POST(request: Request) {
    if (!usesWorkerCredits()) return reply(404, { code: 'DISABLED' });
    if (request.headers.get('origin') !== new URL(request.url).origin ||
        !/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) {
        return reply(403, { code: 'INVALID_ORIGIN' });
    }
    const parsed = purchase.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return reply(400, { code: 'INVALID_PURCHASE' });
    const client = await createAuthedClient();
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user || user.is_anonymous || user.id !== parsed.data.expectedUser) {
        return reply(401, { code: 'SESSION_CHANGED' });
    }
    if (activeUnlocks.has(user.id)) return reply(409, { code: 'PURCHASE_IN_PROGRESS' });
    activeUnlocks.add(user.id);
    try {
        return await unlockForMember(client, user.id, parsed.data);
    } finally {
        activeUnlocks.delete(user.id);
    }
}

async function unlockForMember(client: Awaited<ReturnType<typeof createAuthedClient>>, userId: string,
    { expectedBalance, names, selectedDay, selectedGender, selectedLetter }: z.infer<typeof purchase>) {
    const { data: profile, error } = await client.from('user_profiles')
        .select('tier, credits, welcome_credits, welcome_credits_granted_at').eq('id', userId).single();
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
                user_id: userId,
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
