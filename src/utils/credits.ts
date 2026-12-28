import { supabase } from '@/utils/supabase';
import { availableSearchCredits } from '@/lib/searchPurchase';

/**
 * คำนวณเครดิตที่ใช้ได้จริง (รวม welcome_credits ที่ยังไม่หมดอายุ)
 * ใช้แทน `.select('credits')` เมื่อต้องการแสดงยอดเครดิตรวม
 */
export async function getEffectiveCredits(userId: string): Promise<{
    total: number;
    purchased: number;
    welcome: number;
    welcomeExpiresAt: Date | null;
    welcomeExpired: boolean;
}> {
    const { data, error } = await supabase
        .from('user_profiles')
        .select('credits, welcome_credits, welcome_credits_granted_at')
        .eq('id', userId)
        .maybeSingle();

    if (error || !data) {
        return { total: 0, purchased: 0, welcome: 0, welcomeExpiresAt: null, welcomeExpired: true };
    }

    const purchased = data.credits ?? 0;
    const total = calculateEffectiveCredits(data);
    const welcome = total - purchased;
    const welcomeExpiresAt = welcome > 0
        ? new Date(Date.parse(data.welcome_credits_granted_at) + 30 * 86400000)
        : null;

    return {
        total,
        purchased,
        welcome,
        welcomeExpiresAt,
        welcomeExpired: !welcomeExpiresAt,
    };
}

/**
 * คำนวณเครดิตรวมจาก data object (สำหรับ inline use)
 * ใช้เมื่อมี data จาก query อยู่แล้ว ไม่ต้อง query ใหม่
 */
export function calculateEffectiveCredits(data: {
    credits?: number | null;
    welcome_credits?: number | null;
    welcome_credits_granted_at?: string | null;
}): number {
    return availableSearchCredits({
        credits: data.credits ?? 0,
        welcome_credits: data.welcome_credits ?? 0,
        welcome_credits_granted_at: data.welcome_credits_granted_at ?? null,
    });
}
