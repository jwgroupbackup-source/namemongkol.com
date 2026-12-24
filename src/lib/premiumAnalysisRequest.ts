import { z } from 'zod';

export const LEGACY_PREMIUM_COST = 30;
export const LEGACY_PREMIUM_FLOW = 'legacy_vvip_v1';

export const premiumUnavailableMessage = 'ยังยืนยันผลไม่ได้ กรุณาลองรายการเดิมอีกครั้ง ระบบจะตรวจสอบเลขรายการก่อนหักเครดิต';

export async function readPremiumResponse(response: Response) {
    // A proxy can return plain text or HTML even when the API uses JSON.
    const data = await response.json().catch(() => null);
    if (!data || typeof data !== 'object') throw new Error(premiumUnavailableMessage);
    if (!response.ok || data.success !== true) {
        throw new Error(typeof data.error === 'string' && data.error ? data.error : premiumUnavailableMessage);
    }
    if (!Array.isArray(data.results) || !data.results.length || !Number.isFinite(data.remainingCredits)) {
        throw new Error(premiumUnavailableMessage);
    }
    return data;
}

export const premiumAnalysisInputSchema = z.object({
    surname: z.string().trim().min(1).max(100).regex(/^[\p{L}\p{M}\s'-]+$/u),
    birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
        const date = new Date(`${value}T12:00:00Z`);
        return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
            && value >= '1907-01-01' && value <= '2047-12-31';
    }),
    birthTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    gender: z.enum(['male', 'female']),
    focus: z.enum(['WEALTH', 'JOB', 'HEALTH', 'LOVE', 'PATRON']),
    excludedNames: z.array(z.string().min(1).max(100)).max(2000).default([]),
    isNewBatch: z.boolean().default(false),
}).strict();

export const premiumAnalysisRequestSchema = z.object({
    requestId: z.uuid(),
    input: premiumAnalysisInputSchema,
}).strict();
export type PremiumAnalysisInput = z.infer<typeof premiumAnalysisInputSchema>;

type SessionStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const requestKey = (userId: string, digest: string) => `nm_premium_pending:v1:${userId}:${digest}`;
export const premiumAnalysisLastRequestKey = (userId: string) => `nm_premium_last:v1:${userId}`;

// Persist only a hash and opaque request ID. A lost response/reload must reuse the
// same purchase request; personal form fields never go into browser storage.
async function inputKey(userId: string, input: PremiumAnalysisInput) {
    const canonical = premiumAnalysisInputSchema.parse(input);
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(canonical)));
    const digest = Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
    return requestKey(userId, digest);
}

export async function pendingPremiumAnalysisRequest(userId: string, input: PremiumAnalysisInput, storage: SessionStore) {
    const stored = storage.getItem(await inputKey(userId, input));
    return stored && z.uuid().safeParse(stored).success ? stored : null;
}

export async function premiumAnalysisAttempt(userId: string, input: PremiumAnalysisInput, storage: SessionStore) {
    const key = await inputKey(userId, input);
    // Fail before sending a purchase if persistence is unavailable. A fresh ID on
    // every retry could charge again after an ambiguous network failure.
    const stored = storage.getItem(key);
    const requestId = stored && z.uuid().safeParse(stored).success ? stored : crypto.randomUUID();
    storage.setItem(key, requestId);
    storage.setItem(premiumAnalysisLastRequestKey(userId), requestId);
    return { requestId, complete: () => storage.removeItem(key) };
}
