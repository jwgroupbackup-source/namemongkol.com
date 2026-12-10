import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { consumeWallpaperIntent, parseWallpaperIntent, readWallpaperIntent, saveWallpaperIntent, wallpaperReturnPath, wallpaperTrafficSource, WALLPAPER_INTENT_TTL, type WallpaperDownloadIntent } from './wallpaperDownloadIntent';

let values: Map<string, string>;
beforeEach(() => {
    values = new Map();
    vi.stubGlobal('sessionStorage', { getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } });
});
afterEach(() => { vi.unstubAllGlobals(); });
const intent = (): WallpaperDownloadIntent => ({ attemptId: 'attempt-123', wallpaperId: 2, premium: false,
    returnPath: wallpaperReturnPath('/wallpapers/day/monday', '?utm_source=google', 2, 'attempt-123'),
    trafficSource: 'google_organic', createdAt: Date.now() });

describe('pending wallpaper downloads', () => {
    it('preserves the selected image and filters, and consumes once before refresh/Strict Mode', () => {
        const pending = intent();
        expect(saveWallpaperIntent(pending)).toBe(true);
        expect(readWallpaperIntent()).toEqual(pending);
        expect(consumeWallpaperIntent('different-attempt')).toBeNull();
        expect(consumeWallpaperIntent(pending.attemptId)).toEqual(pending);
        expect(consumeWallpaperIntent(pending.attemptId)).toBeNull();
    });
    it('keeps organic attribution across OAuth', () => {
        expect(wallpaperTrafficSource(() => 'google_organic')).toBe('google_organic');
        expect(wallpaperTrafficSource(() => 'other')).toBe('google_organic');
        saveWallpaperIntent(intent());
        expect(wallpaperTrafficSource(() => 'direct')).toBe('google_organic');
    });
    it('rejects expired, future, corrupt and mismatched intentions', () => {
        const pending = intent();
        for (const invalid of [
            { ...pending, createdAt: Date.now() - WALLPAPER_INTENT_TTL },
            { ...pending, createdAt: Date.now() + 60_000 },
            { ...pending, returnPath: '//evil.test' },
            { ...pending, wallpaperId: 999 },
            { ...pending, premium: 'false' },
        ]) expect(parseWallpaperIntent(JSON.stringify(invalid))).toBeNull();
        expect(parseWallpaperIntent('{')).toBeNull();
    });
    it('falls back to manual download when storage is blocked', () => {
        vi.stubGlobal('sessionStorage', { getItem: () => { throw new Error('Blocked'); }, setItem: () => { throw new Error('Blocked'); } });
        expect(saveWallpaperIntent(intent())).toBe(false);
        expect(readWallpaperIntent()).toBeNull();
        expect(consumeWallpaperIntent('attempt-123')).toBeNull();
        expect(wallpaperTrafficSource(() => 'direct')).toBe('direct');
    });
});
