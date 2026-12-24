export const SEARCH_UNLOCK_COST = 10;
export const SEARCH_UNLOCK_COUNT = 20;

export function availableSearchCredits(profile: {
    credits: number | null;
    welcome_credits: number | null;
    welcome_credits_granted_at: string | null;
}) {
    const expires = Date.parse(profile.welcome_credits_granted_at ?? '') + 30 * 86400000;
    return (profile.credits ?? 0) + (Date.now() < expires ? Math.max(0, profile.welcome_credits ?? 0) : 0);
}
