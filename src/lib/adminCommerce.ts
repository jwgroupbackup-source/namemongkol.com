import { z } from 'zod';
import { createClient } from '@/utils/supabaseServer';
import { commerceService } from './commerceServer';
import { thaiActivityDate, shiftActivityDate, activityDateIsValid } from './memberActivityDates';

export async function adminCommerceAuth() {
    const client = await createClient();
    const { data: { user }, error } = await client.auth.getUser();
    if (error || !user || user.is_anonymous) return { ok: false as const, status: 401 as const, error: 'กรุณาเข้าสู่ระบบผู้ดูแล' };
    const { data, error: roleError } = await client.from('user_profiles').select('role').eq('id', user.id).maybeSingle();
    if (roleError) return { ok: false as const, status: 503 as const, error: 'ยังตรวจสอบสิทธิ์ไม่ได้' };
    if (data?.role !== 'admin') return { ok: false as const, status: 403 as const, error: 'สำหรับผู้ดูแลระบบเท่านั้น' };
    return { ok: true as const, service: commerceService(), user };
}
export function commerceDates(params: URLSearchParams) {
    const today = thaiActivityDate();
    const to = params.get('to') ?? shiftActivityDate(today, -1);
    const from = params.get('from') ?? shiftActivityDate(today, -30);
    if (!activityDateIsValid(from) || !activityDateIsValid(to) || from > to || to > today || from < shiftActivityDate(to, -90)) return null;
    return { from, to };
}
const count = z.number().nonnegative();
export const commerceMetricsSchema = z.object({
    stats: z.object({ totalUsers: count, totalCredits: count, totalSlips: count, totalRevenue: count }),
    summary: z.object({ signups: count, buyers: count, firstBuyers: count, premiumBuyers: count, transactions: count, grossRevenue: count, refunds: count, missingCosts: count, netRevenue: z.number().nullable(), maturedSignups: count, paidWithin7Days: count }),
    segments: z.array(z.object({ segment: z.string(), offerSessions: count, previewSessions: count, checkoutSessions: count, buyers: count, grossRevenue: count, unlockedSets: count })),
    sources: z.array(z.object({ source: z.string(), buyers: count, revenue: count })),
    payments: z.array(z.object({ id: z.uuid(), created_at: z.string(), package_id: z.string().nullable(), gross_satang: count, gateway_fee_satang: count.nullable(), service_cost_satang: count.nullable(), refunded_satang: count })),
});
export type CommerceMetrics = z.infer<typeof commerceMetricsSchema>;
