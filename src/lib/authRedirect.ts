import { previewAdminPages } from './previewRoutes';

/** Keep auth navigation on this site, including nested wallpaper routes. */
export function safeAuthRedirect(value: unknown, fallback = '/'): string {
    if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return fallback;
    try {
        // Reject escaped separators/control characters as well as their encoded forms.
        const decoded = decodeURIComponent(value);
        if (/[\\\u0000-\u001f\u007f]/.test(decoded) || decoded.startsWith('//')) return fallback;
        const base = 'https://namemongkol.invalid';
        const url = new URL(value, base);
        if (url.origin !== base || url.pathname.startsWith('//')) return fallback;
        if (process.env.NEXT_PUBLIC_CF_PREVIEW === '1' && !previewAdminPages.includes(url.pathname) &&
            /^\/(login|api|auth|admin|topup|register|history|profile|slip-verification|dev-pricing-demo)(\/|$)/i.test(url.pathname)) return fallback;
        return `${url.pathname}${url.search}${url.hash}`;
    } catch { return fallback; }
}

export const previewReturnCookie = '__Host-nm-preview-next';

export function usesExactAuthCallback(): boolean {
    return process.env.NEXT_PUBLIC_CF_PREVIEW === '1' || process.env.NEXT_PUBLIC_CF_STAGING === '1';
}

export function oauthCallbackUrl(redirect: string): string {
    const path = safeAuthRedirect(redirect);
    const callback = `${window.location.origin}/auth/callback`;
    if (!usesExactAuthCallback()) return `${callback}?next=${encodeURIComponent(path)}`;

    // Keep redirectTo identical to the exact workers.dev URL in Supabase.
    document.cookie = `${previewReturnCookie}=${encodeURIComponent(path)}; Path=/; Max-Age=600; Secure; SameSite=Lax`;
    return callback;
}

export function passwordRecoveryUrl(redirect: string): string {
    const path = `/auth/update-password?${new URLSearchParams({ redirect: safeAuthRedirect(redirect) })}`;
    // Exchange PKCE on the allowlisted Worker callback, then open the form
    // with the resulting session on the same host.
    return usesExactAuthCallback() ? oauthCallbackUrl(path) : `${window.location.origin}${path}`;
}

export function isWallpaperRedirect(value: string): boolean {
    const path = safeAuthRedirect(value).split(/[?#]/, 1)[0];
    return path === '/wallpapers' || path.startsWith('/wallpapers/');
}

export function authPagePath(page: '/login' | '/register', redirect: string): string {
    return `${page}?${new URLSearchParams({ redirect: safeAuthRedirect(redirect) })}`;
}
