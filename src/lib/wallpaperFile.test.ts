import { afterEach, expect, it, vi } from 'vitest';
import { prepareWallpaperFile } from './wallpaperFile';

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('does not return a successful fallback for an HTTP error or a non-image', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(new Response('Not found', { status: 404 }))
        .mockResolvedValueOnce(new Response('<html>Oops</html>', { headers: { 'Content-Type': 'text/html' } }));
    vi.stubGlobal('fetch', fetcher);
    await expect(prepareWallpaperFile('/missing.webp')).rejects.toThrow('โหลดไฟล์ภาพไม่สำเร็จ');
    await expect(prepareWallpaperFile('/wrong.webp')).rejects.toThrow('ไฟล์ภาพไม่ถูกต้อง');
});

it('rejects undecodable bytes even when the response claims to be an image', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(new Blob(['image-bytes'], { type: 'image/webp' }))));
    vi.stubGlobal('window', { Image: class {
        onerror?: () => void;
        set src(value: string) { if (value) queueMicrotask(() => this.onerror?.()); }
    } });
    await expect(prepareWallpaperFile('/image.webp')).rejects.toThrow('ไฟล์ภาพไม่ถูกต้อง');
});

it('falls back to original bytes when a decoded image cannot be converted to PNG', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(new Blob(['image-bytes'], { type: 'image/webp' }))));
    vi.stubGlobal('window', { Image: class {
        onload?: () => void;
        set src(value: string) { if (value) queueMicrotask(() => this.onload?.()); }
    } });
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    const result = await prepareWallpaperFile('/image.webp');
    expect(result.format).toBe('webp_fallback');
    expect(await result.blob.text()).toBe('image-bytes');
});

it('returns PNG bytes after successful image decoding and conversion', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(new Blob(['webp-bytes'], { type: 'image/webp' }))));
    vi.stubGlobal('window', { Image: class {
        naturalWidth = 100;
        naturalHeight = 200;
        onload?: () => void;
        set src(value: string) { if (value) queueMicrotask(() => this.onload?.()); }
    } });
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({ drawImage: vi.fn() }),
        toBlob: (receive: (blob: Blob) => void) => receive(new Blob(['png-bytes'], { type: 'image/png' })) }) });
    const result = await prepareWallpaperFile('/image.webp');
    expect(result.format).toBe('png');
    expect(result.blob.type).toBe('image/png');
    expect(await result.blob.text()).toBe('png-bytes');
});

it('releases image URLs if image decoding never settles before the timeout', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(new Blob(['image-bytes'], { type: 'image/webp' }))));
    vi.stubGlobal('window', { Image: class { src = ''; } });
    const revoke = vi.spyOn(URL, 'revokeObjectURL');
    const pending = prepareWallpaperFile('/stalled.webp');
    const failure = expect(pending).rejects.toThrow('timed out');
    await vi.advanceTimersByTimeAsync(20_000);
    await failure;
    expect(revoke).toHaveBeenCalledTimes(1);
});
