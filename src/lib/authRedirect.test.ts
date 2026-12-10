import { describe, expect, it } from 'vitest';
import { authPagePath, isWallpaperRedirect, safeAuthRedirect } from './authRedirect';

describe('auth return paths', () => {
    it.each(['https://evil.test', '//evil.test', '/\\evil.test', '/%2f%2fevil.test', '/%5cevil.test', '/foo%0abar', '/foo\r\nbar', '/%zz', null])('rejects unsafe destination %s', path => {
        expect(safeAuthRedirect(path)).toBe('/');
    });
    it('preserves nested routes, filters and an encoded redirect through register/login', () => {
        const path = '/wallpapers/day/monday?id=2&resumeDownload=attempt-123&utm_source=google';
        expect(safeAuthRedirect(path)).toBe(path);
        expect(new URL(authPagePath('/register', path), 'https://local.test').searchParams.get('redirect')).toBe(path);
        expect(isWallpaperRedirect(path)).toBe(true);
        expect(isWallpaperRedirect('/wallpapers-evil')).toBe(false);
        expect(safeAuthRedirect('/compare-names?one=1')).toBe('/compare-names?one=1');
    });
});
