import { z } from 'zod';

export const PREMIUM_ANALYSIS_COST = 30;
export const namingIntentSchema = z.enum(['baby', 'rename']);
export type NamingIntent = z.infer<typeof namingIntentSchema>;
export type MemberTier = 'free' | 'pro' | 'vvip';
export const PACKAGE_TIERS: Record<string, MemberTier> = {
    tier_starter: 'free', tier_pro: 'pro', tier_whale: 'vvip',
};
export const pricingTierSchema = z.object({
    id: z.enum(['tier_starter', 'tier_pro', 'tier_whale']),
    name: z.string(), price: z.coerce.number().positive().finite(),
    credits: z.number().int().positive(), description: z.string().nullable().optional(),
    popular: z.boolean().nullable().optional(), color: z.string().nullable().optional(),
});
export type PricingTier = z.infer<typeof pricingTierSchema>;

export function safeReturnPath(value: unknown, fallback = '/premium-analysis'): string {
    if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || /[\\\r\n]/.test(value)) return fallback;
    try {
        const url = new URL(value, 'https://namemongkol.invalid');
        return ['/premium-analysis', '/premium-search', '/compare-names', '/nicknames', '/history', '/wallpapers', '/topup'].includes(url.pathname)
            ? `${url.pathname}${url.search}` : fallback;
    } catch { return fallback; }
}

export const commerceContextSchema = z.object({
    segment: namingIntentSchema.optional(),
    entry_path: z.string().max(500).regex(/^\/[^?#]*$/).optional(),
    traffic_source: z.enum(['google_organic', 'other_organic', 'campaign', 'direct', 'internal', 'other']).optional(),
    session_id: z.string().max(100).regex(/^[a-zA-Z0-9_-]+$/).optional(),
}).strip();
export type CommerceContext = z.infer<typeof commerceContextSchema>;

export function hasPremiumAccess(tier: unknown): boolean { return tier === 'pro' || tier === 'vvip'; }
export function premiumRuns(credits: number): number { return Math.floor(credits / PREMIUM_ANALYSIS_COST); }

export const namingDays = ['sunday', 'monday', 'tuesday', 'wednesday', 'wednesday_night', 'thursday', 'friday', 'saturday'] as const;
export const premiumInputSchema = z.object({
    segment: namingIntentSchema.default('baby'),
    surname: z.string().trim().min(1, 'กรุณากรอกนามสกุล').max(100).regex(/^[\p{L}\p{M}\s'-]+$/u, 'กรุณาตรวจสอบนามสกุล'),
    birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
        const date = new Date(`${value}T12:00:00Z`);
        return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value && value >= '1907-01-01' && value <= '2047-12-31';
    }, 'วันเกิดไม่ถูกต้อง').nullable().default(null),
    birthTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().default(null),
    day: z.enum(namingDays).default('monday'),
    gender: z.enum(['all', 'male', 'female']).default('all'),
    focus: z.enum(['WEALTH', 'JOB', 'HEALTH', 'LOVE', 'PATRON']).default('WEALTH'),
    excludedNames: z.array(z.string().max(100)).max(200).default([]),
});
export type PremiumInput = z.infer<typeof premiumInputSchema>;

export function topupPath(context: { segment?: NamingIntent; returnTo?: string; packageId?: string } = {}): string {
    const params = new URLSearchParams({ packageId: context.packageId ?? 'tier_pro', returnTo: safeReturnPath(context.returnTo) });
    if (context.segment) params.set('intent', context.segment);
    return `/topup?${params}`;
}
