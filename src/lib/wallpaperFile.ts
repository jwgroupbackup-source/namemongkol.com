import { withWallpaperTimeout } from './wallpaperRequest';

type PreparedWallpaperFile = { blob: Blob; format: 'png' | 'webp_fallback' };

/** Fetch first: a failed image request must never be reported as a download. */
export async function prepareWallpaperFile(image: string): Promise<PreparedWallpaperFile> {
    return withWallpaperTimeout(async signal => {
        const response = await fetch(image, { signal });
        if (!response.ok) throw new Error('โหลดไฟล์ภาพไม่สำเร็จ กรุณาลองใหม่');
        const original = await response.blob();
        if (!original.size || !original.type.startsWith('image/')) throw new Error('ไฟล์ภาพไม่ถูกต้อง กรุณาลองใหม่');
        const source = URL.createObjectURL(original);
        const img = new window.Image();
        let onAbort: (() => void) | undefined;
        try {
            return await new Promise<PreparedWallpaperFile>((resolve, reject) => {
                onAbort = () => reject(signal.reason ?? new Error('การเตรียมภาพถูกยกเลิก'));
                signal.addEventListener('abort', onAbort, { once: true });
                if (signal.aborted) { onAbort(); return; }
                const fallback = () => resolve({ blob: original, format: 'webp_fallback' });
                img.onload = () => {
                    if (signal.aborted) { onAbort?.(); return; }
                    try {
                        const canvas = document.createElement('canvas');
                        canvas.width = img.naturalWidth;
                        canvas.height = img.naturalHeight;
                        const ctx = canvas.getContext('2d');
                        if (!ctx) { fallback(); return; }
                        ctx.drawImage(img, 0, 0);
                        canvas.toBlob(blob => {
                            if (signal.aborted) { onAbort?.(); return; }
                            if (blob) resolve({ blob, format: 'png' });
                            else fallback();
                        }, 'image/png');
                    } catch { fallback(); }
                };
                // MIME alone cannot establish that these are usable image bytes.
                img.onerror = () => reject(new Error('ไฟล์ภาพไม่ถูกต้อง กรุณาลองใหม่'));
                img.src = source;
            });
        } finally {
            if (onAbort) signal.removeEventListener('abort', onAbort);
            img.onload = null;
            img.onerror = null;
            img.src = '';
            URL.revokeObjectURL(source);
        }
    }, 20_000);
}
