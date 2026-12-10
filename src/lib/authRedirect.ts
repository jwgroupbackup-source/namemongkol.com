/** Keep auth navigation on this site, including nested wallpaper routes. */
export function safeAuthRedirect(value: unknown, fallback = '/'): string {
    if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return fallback;
    try {
        // Reject escaped separators/control characters as well as their encoded forms.
        const decoded = decodeURIComponent(value);
        if (/[\\\u0000-\u001f\u007f]/.test(decoded) || decoded.startsWith('//')) return fallback;
        const base = 'https://namemongkol.invalid';
        const url = new URL(value, base);
        if (url.origin !== base) return fallback;
        return `${url.pathname}${url.search}${url.hash}`;
    } catch { return fallback; }
}

export function isWallpaperRedirect(value: string): boolean {
    const path = safeAuthRedirect(value).split(/[?#]/, 1)[0];
    return path === '/wallpapers' || path.startsWith('/wallpapers/');
}

export function authPagePath(page: '/login' | '/register', redirect: string): string {
    return `${page}?${new URLSearchParams({ redirect: safeAuthRedirect(redirect) })}`;
}
