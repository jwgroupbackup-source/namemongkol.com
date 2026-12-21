import { describe, expect, test } from 'vitest';

import {
    LIVE_STATS_FETCH_INIT,
    ONLINE_STATS_POLL_MS,
    STATS_IDLE_DELAY_MS,
    STATS_POLL_MS,
    formatOnlineActivity,
    formatRealtimeCount,
} from './heroLiveStats';

describe('hero live stats helpers', () => {
    test('requests cached stats at a Vercel budget-friendly cadence', () => {
        expect(LIVE_STATS_FETCH_INIT).toEqual({ cache: 'default' });
        expect(STATS_POLL_MS).toBe(10 * 60 * 1000);
        expect(ONLINE_STATS_POLL_MS).toBe(5 * 60 * 1000);
        expect(STATS_IDLE_DELAY_MS).toBeGreaterThanOrEqual(2_000);
    });

    test('dates session activity by its Bangkok snapshot time rather than the browser clock', () => {
        expect(formatOnlineActivity(3, '2026-12-31T17:03:00.000Z')).toBe('3 เซสชันใน 5 นาที • อัปเดต 00:03 น.');
        expect(formatOnlineActivity(2, 'invalid')).toBe('');
        expect(formatOnlineActivity(0, '2026-12-31T17:03:00.000Z')).toBe('');
    });

    test('formats only positive numbers for social proof counts', () => {
        expect(formatRealtimeCount(258)).toBe('258');
        expect(formatRealtimeCount(0)).toBeNull();
        expect(formatRealtimeCount(-1)).toBeNull();
        expect(formatRealtimeCount(undefined)).toBeNull();
    });
});
