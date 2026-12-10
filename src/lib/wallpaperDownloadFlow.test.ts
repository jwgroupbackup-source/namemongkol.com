import { describe, expect, it, vi } from 'vitest';
import { runWallpaperDownload } from './wallpaperDownloadFlow';

function flow(premium = true) {
    const order: string[] = [];
    return { premium, order,
        confirm: vi.fn(async () => { order.push('confirm'); return true; }),
        prepare: vi.fn(async () => { order.push('prepare'); return 'file'; }),
        debit: vi.fn(async () => { order.push('debit'); }),
        deliver: vi.fn(() => { order.push('deliver'); }),
    };
}
describe('wallpaper download credit boundaries', () => {
    it('requires explicit confirmation and a usable file before charging', async () => {
        const options = flow();
        await runWallpaperDownload(options);
        expect(options.order).toEqual(['confirm', 'prepare', 'debit', 'deliver']);
        expect(options.debit).toHaveBeenCalledTimes(1);
    });
    it('never confirms or debits a free image, including an automatic resume', async () => {
        const options = flow(false);
        await runWallpaperDownload(options);
        expect(options.order).toEqual(['prepare', 'deliver']);
    });
    it('cancelling does not prepare or debit', async () => {
        const options = flow();
        options.confirm.mockResolvedValue(false);
        expect(await runWallpaperDownload(options)).toBe(false);
        expect(options.prepare).not.toHaveBeenCalled();
        expect(options.debit).not.toHaveBeenCalled();
    });
    it('a failed file request does not debit or deliver', async () => {
        const options = flow();
        options.prepare.mockRejectedValue(new Error('Offline'));
        await expect(runWallpaperDownload(options)).rejects.toThrow('Offline');
        expect(options.debit).not.toHaveBeenCalled();
        expect(options.deliver).not.toHaveBeenCalled();
    });
    it('an ambiguous debit fails without retrying or delivering', async () => {
        const options = flow();
        options.debit.mockRejectedValue(new Error('Unknown transaction result'));
        await expect(runWallpaperDownload(options)).rejects.toThrow('Unknown transaction result');
        expect(options.debit).toHaveBeenCalledTimes(1);
        expect(options.deliver).not.toHaveBeenCalled();
    });
});
