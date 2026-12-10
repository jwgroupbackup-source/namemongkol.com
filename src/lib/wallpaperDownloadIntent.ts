import { isWallpaperRedirect, safeAuthRedirect } from './authRedirect';

export const WALLPAPER_INTENT_KEY = 'nm_wallpaper_download_intent_v1';
export const WALLPAPER_INTENT_TTL = 30 * 60 * 1000;
export const WALLPAPER_RESUME_PARAM = 'resumeDownload';
export interface WallpaperDownloadIntent {
    attemptId: string;
    wallpaperId: number;
    wallpaperName?: string;
    premium: boolean;
    returnPath: string;
    trafficSource: string;
    createdAt: number;
}

export function wallpaperReturnPath(path: string, search: string, wallpaperId: number, attemptId: string): string {
    const url = new URL(safeAuthRedirect(`${path}${search}`, '/wallpapers'), 'https://namemongkol.invalid');
    url.searchParams.set('id', String(wallpaperId));
    url.searchParams.set(WALLPAPER_RESUME_PARAM, attemptId);
    return `${url.pathname}${url.search}`;
}

export function parseWallpaperIntent(raw: string | null, now = Date.now()): WallpaperDownloadIntent | null {
    if (!raw) return null;
    try {
        const value = JSON.parse(raw) as WallpaperDownloadIntent;
        if (!value || typeof value.attemptId !== 'string' || !/^[a-zA-Z0-9_-]{8,100}$/.test(value.attemptId)
            || !Number.isSafeInteger(value.wallpaperId) || value.wallpaperId < 1
            || (value.wallpaperName !== undefined && (typeof value.wallpaperName !== 'string' || value.wallpaperName.length > 200))
            || typeof value.premium !== 'boolean' || typeof value.trafficSource !== 'string'
            || !['google_organic', 'direct', 'other', 'unknown'].includes(value.trafficSource)
            || typeof value.createdAt !== 'number' || !Number.isFinite(value.createdAt)
            || value.createdAt > now || now - value.createdAt >= WALLPAPER_INTENT_TTL
            || typeof value.returnPath !== 'string' || safeAuthRedirect(value.returnPath) !== value.returnPath
            || !isWallpaperRedirect(value.returnPath)) return null;
        const url = new URL(value.returnPath, 'https://namemongkol.invalid');
        if (url.searchParams.get('id') !== String(value.wallpaperId)
            || url.searchParams.get(WALLPAPER_RESUME_PARAM) !== value.attemptId) return null;
        return value;
    } catch { return null; }
}

export function readWallpaperIntent(): WallpaperDownloadIntent | null {
    try { return parseWallpaperIntent(sessionStorage.getItem(WALLPAPER_INTENT_KEY)); }
    catch { return null; }
}

export function saveWallpaperIntent(intent: WallpaperDownloadIntent): boolean {
    try {
        const raw = JSON.stringify(intent);
        sessionStorage.setItem(WALLPAPER_INTENT_KEY, raw);
        return sessionStorage.getItem(WALLPAPER_INTENT_KEY) === raw;
    } catch { return false; }
}

/** Consume before starting any async work, including React Strict Mode effects. */
export function consumeWallpaperIntent(attemptId: string): WallpaperDownloadIntent | null {
    const intent = readWallpaperIntent();
    if (intent?.attemptId !== attemptId) return null;
    try {
        sessionStorage.removeItem(WALLPAPER_INTENT_KEY);
        return sessionStorage.getItem(WALLPAPER_INTENT_KEY) === null ? intent : null;
    } catch { return null; }
}

export function intentMetadata(intent: WallpaperDownloadIntent) {
    return {
        tracking_version: 2,
        download_attempt_id: intent.attemptId,
        wallpaper_id: intent.wallpaperId,
        premium: intent.premium,
        traffic_source: intent.trafficSource,
    };
}

/** Preserve acquisition attribution through the OAuth round trip in this tab. */
export function wallpaperTrafficSource(classify: () => string): string {
    const intent = readWallpaperIntent();
    if (intent) return intent.trafficSource;
    const key = 'nm_wallpaper_source_v2';
    try {
        const stored = JSON.parse(sessionStorage.getItem(key) || 'null');
        if (stored && typeof stored.source === 'string' && Date.now() >= stored.at
            && Date.now() - stored.at < WALLPAPER_INTENT_TTL) return stored.source;
    } catch { /* Storage is optional. */ }
    const source = classify();
    try { sessionStorage.setItem(key, JSON.stringify({ source, at: Date.now() })); } catch { /* Optional. */ }
    return source;
}
