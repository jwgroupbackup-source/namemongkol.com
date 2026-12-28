import { usesWorkerCredits } from '@/lib/cloudflareAccess';
import { z } from 'zod';
import { ZODIAC_IDS } from '@/data/wallpapers';
import { availableSearchCredits } from '@/lib/searchPurchase';
import { createAuthedClient } from '@/lib/sessionClient';

const short = z.string().max(100);
const history = z.object({
    selectedDay: short, selectedScore: z.union([short, z.number().finite()]), leadingChar: short, selectedLetter: short,
    names: z.array(z.object({
        name: short.min(1), totalScore: z.number().finite(), suitableDays: z.array(short).max(10),
        scoreBreakdown: z.array(z.string().max(300)).max(30),
    }).strict()).min(1).max(20),
}).strict();
const base = z.object({
    expectedUser: z.string().uuid(),
    expectedBalance: z.number().int().nonnegative(),
    confirmedCost: z.number().int().positive(),
}).strict();
const fixedCosts = { 'name-generator': 50, 'home-analysis': 10, certificate: 20, 'custom-wallpaper': 15 };
const purchase = z.discriminatedUnion('service', [
    base.extend({ service: z.enum(['name-generator', 'home-analysis', 'certificate', 'custom-wallpaper']) }),
    base.extend({ service: z.literal('premium-search'), details: z.object({ history: history.optional() }).strict().optional() }),
    base.extend({ service: z.literal('name-analysis'), details: z.object({ count: z.number().int().min(1).max(1000) }).strict() }),
    base.extend({ service: z.literal('wallpaper'), details: z.object({ wallpaperId: z.number().int().positive() }).strict() }),
]);
type Purchase = z.infer<typeof purchase>;
type Client = Awaited<ReturnType<typeof createAuthedClient>>;

function reply(status: number, fields: Record<string, unknown>) {
    return Response.json({ success: status === 200, ...fields }, { status, headers: { 'Cache-Control': 'private, no-store' } });
}
function reject(status: number, code: string, error: string) {
    return reply(status, { code, error });
}

async function price(client: Client, item: Purchase) {
    switch (item.service) {
        case 'premium-search': return 15;
        case 'name-analysis': return item.details.count <= 10 ? 5 : item.details.count <= 100 ? 30 : 100;
        case 'wallpaper': {
            if (ZODIAC_IDS.has(item.details.wallpaperId)) return 10;
            const { data, error } = await client.from('wallpapers').select('premium')
                .eq('id', item.details.wallpaperId).maybeSingle();
            if (error || data?.premium !== true) return null;
            return 15;
        }
        default: return fixedCosts[item.service];
    }
}

// Both optional writes run after settlement. Losing a counter or history row
// must never trigger a second charge or prevent delivery of a paid result.
async function record(client: Client, item: Purchase, tier: string) {
    if (item.service === 'wallpaper') {
        const result = await client.rpc('increment_wallpaper_downloads', { wallpaper_id: item.details.wallpaperId });
        return !result.error;
    }
    if (item.service === 'premium-search' && item.details?.history && ['pro', 'vvip'].includes(tier)) {
        const { names, ...input } = item.details.history;
        const result = await client.from('analysis_history').insert({
            user_id: item.expectedUser, type: 'gacha', input_data: input,
            result_data: names.map(row => ({
                name: row.name, totalScore: row.totalScore,
                meaning: 'เหมาะกับวัน: ' + row.suitableDays.join(', '), notes: row.scoreBreakdown,
            })),
        });
        return !result.error;
    }
    return true;
}

const pending = new Set<string>();
const insufficient = () => reject(409, 'INSUFFICIENT_CREDITS', 'เครดิตไม่เพียงพอ ไม่มีการหักเครดิต');

export async function POST(request: Request) {
    if (!usesWorkerCredits()) return reply(404, { code: 'DISABLED' });
    if (request.headers.get('origin') !== new URL(request.url).origin ||
        !/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) {
        return reject(403, 'INVALID_ORIGIN', 'กรุณาทำรายการจากหน้าเว็บไซต์');
    }
    const parsed = purchase.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return reject(400, 'INVALID_PURCHASE', 'ข้อมูลบริการไม่ถูกต้อง กรุณาโหลดหน้าใหม่');
    const item = parsed.data;
    const client = await createAuthedClient();
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user || user.is_anonymous || user.id !== item.expectedUser) {
        return reject(401, 'SESSION_CHANGED', 'บัญชีเปลี่ยนหรือเซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง');
    }
    if (pending.has(user.id)) return reject(409, 'PURCHASE_IN_PROGRESS', 'มีรายการกำลังดำเนินการ กรุณารอตรวจยอดเครดิต');
    pending.add(user.id);
    try {
        const amount = await price(client, item);
        if (amount !== item.confirmedCost) return reject(409, 'PRICE_CHANGED', 'รายการหรือราคาเปลี่ยนไป กรุณาตรวจสอบอีกครั้ง');
        const { data: profile, error } = await client.from('user_profiles')
            .select('tier, credits, welcome_credits, welcome_credits_granted_at').eq('id', user.id).single();
        if (error || !profile) return reject(503, 'PROFILE_UNAVAILABLE', 'โหลดข้อมูลบัญชีไม่ได้ ไม่มีการหักเครดิต');
        const balance = availableSearchCredits(profile);
        if (balance < amount) return insufficient();
        if (balance !== item.expectedBalance) return reject(409, 'BALANCE_CHANGED', 'ยอดเครดิตเปลี่ยนไป กรุณาโหลดหน้าใหม่ก่อนยืนยัน');
        // The existing member RPC locks the profile and charges auth.uid() only.
        const charge = await client.rpc('deduct_credits', { amount });
        if (charge.error?.message === 'Insufficient credits') return insufficient();
        if (charge.error || charge.data === false) throw new Error('Charge unconfirmed');
        const recorded = await record(client, item, profile.tier?.toLowerCase()).catch(() => false);
        return reply(200, { charged: amount, recorded });
    } catch {
        return reject(502, 'CHARGE_UNCONFIRMED', 'ยังยืนยันผลไม่ได้ กรุณาตรวจสอบยอดเครดิตก่อนทำรายการใหม่');
    } finally {
        pending.delete(user.id);
    }
}
