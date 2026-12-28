import { afterEach, expect, it, vi } from 'vitest';
import { calculateEffectiveCredits, getEffectiveCredits } from './credits';

const row = vi.hoisted(() => vi.fn());
vi.mock('@/utils/supabase', () => ({
    supabase: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: row }) }) }) },
}));
afterEach(() => vi.useRealTimers());

it.each([
    [null, 0], ['invalid', 0], ['2026-01-01T00:00:00Z', 0], ['2026-01-01T00:00:01Z', 30],
] as const)('uses the same welcome-credit expiry for loaded and inline balances (%s)', async (granted, usable) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-31T00:00:00Z'));
    const data = { credits: 5, welcome_credits: 30, welcome_credits_granted_at: granted };
    row.mockResolvedValue({ data });
    expect(calculateEffectiveCredits(data)).toBe(5 + usable);
    const loaded = await getEffectiveCredits('fixture');
    expect(loaded).toMatchObject({ total: 5 + usable, purchased: 5, welcome: usable, welcomeExpired: !usable });
    if (!usable) expect(loaded.welcomeExpiresAt).toBeNull();
});
