import { usesWorkerCredits } from '@/lib/cloudflareAccess';
import { supabase } from '@/utils/supabase';
import { confirmedDebit } from './confirmedDebit';
import type { PremiumNameData } from '@/utils/premiumDataParser';
import type { LeadingCharType } from '@/app/premium-search/premiumSearchUtils';

interface UserCreditProfile {
    credits: number | null;
    welcome_credits: number | null;
    welcome_credits_granted_at: string | null;
}

export const getEffectiveUserCredits = async (userId: string): Promise<number | null> => {
    const { data } = await supabase
        .from('user_profiles')
        .select('credits, welcome_credits, welcome_credits_granted_at')
        .eq('id', userId)
        .maybeSingle();

    const profile = data as UserCreditProfile | null;
    if (!profile) return null;

    let total = profile.credits ?? 0;
    if (profile.welcome_credits && profile.welcome_credits > 0 && profile.welcome_credits_granted_at) {
        const grantedAt = new Date(profile.welcome_credits_granted_at).getTime();
        if (Date.now() < grantedAt + 30 * 24 * 60 * 60 * 1000) {
            total += profile.welcome_credits;
        }
    }

    return total;
};


export const getUserTier = async (userId: string): Promise<string> => {
    const { data: profile } = await supabase
        .from('user_profiles')
        .select('tier')
        .eq('id', userId)
        .maybeSingle();

    return (((profile as { tier?: string | null } | null)?.tier) || 'free').toLowerCase();
};

export interface SavePremiumUnlockHistoryParams {
    userId: string;
    selectedDay: string;
    targetScore: string;
    leadingCharType: LeadingCharType;
    selectedLetter: string | null;
    unlockedNames: PremiumNameData[];
}

export async function deductCredits(
    amount: number,
    balance: number,
    params: SavePremiumUnlockHistoryParams,
): Promise<{ recorded?: boolean }> {
    const { userId, selectedDay, targetScore, leadingCharType, selectedLetter, unlockedNames } = params;
    const { error, recorded } = await confirmedDebit('premium-search', userId, amount, balance, {
        history: {
            selectedDay,
            selectedScore: targetScore || 'All',
            leadingChar: leadingCharType,
            selectedLetter: selectedLetter ?? '',
            // Only send the latest batch. Older visible rows have already been recorded.
            names: unlockedNames.slice(-20).map(({ name, totalScore, suitableDays, scoreBreakdown }) =>
                ({ name, totalScore, suitableDays, scoreBreakdown })),
        },
    });
    if (error) throw new Error(error.message);
    return { recorded };
}

export const savePremiumUnlockHistoryIfEligible = async ({
    userId,
    selectedDay,
    targetScore,
    leadingCharType,
    selectedLetter,
    unlockedNames,
}: SavePremiumUnlockHistoryParams): Promise<void> => {
    // The preview server handles tier checks and history as part of the debit request.
    if (usesWorkerCredits()) return;
    const tier = await getUserTier(userId);
    if (tier !== 'pro' && tier !== 'vvip') return;

    await supabase.rpc('cleanup_analysis_history_by_tier');
    const { error } = await supabase.from('analysis_history').insert({
        user_id: userId,
        type: 'gacha',
        input_data: { selectedDay, selectedScore: targetScore || 'All', leadingChar: leadingCharType, selectedLetter },
        result_data: unlockedNames.map(item => ({
            name: item.name,
            totalScore: item.totalScore,
            meaning: `เหมาะกับวัน: ${item.suitableDays.join(', ')}`,
            notes: item.scoreBreakdown
        }))
    });
    if (error) throw error;
};
