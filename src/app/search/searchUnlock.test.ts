import { describe, expect, test, vi } from 'vitest';
import { unlockSearchNames } from './searchUnlock';

function rows(start: number, count: number) {
    return Array.from({ length: count }, (_, i) => ({
        name: `ชื่อ${start + i}`, numerology: 42, suitableDays: ['monday'],
    }));
}

function page(number = 1, total = 75) {
    const offset = (number - 1) * 50;
    return {
        page: number, total, pageSize: 50, totalPages: Math.ceil(total / 50),
        dataSource: 'database' as 'database' | 'fallback',
        data: rows(offset, Math.min(50, total - offset)),
    };
}

function setup() {
    return {
        filtersReady: true, isLoadingNames: false, namesError: null,
        dataSource: 'database' as const, names: rows(0, 10),
        visibleCount: 10, loadedPage: 0, total: 75, totalPages: 2,
        requestPage: vi.fn(async (number: number) => page(number)),
        isCurrent: vi.fn(() => true),
        confirm: vi.fn(async () => true),
        deduct: vi.fn(async () => ({ error: null })),
    };
}

describe('search unlock', () => {
    test('merges the ten letter previews with the canonical page before charging once', async () => {
        const request = setup();
        request.names = rows(45, 10);
        const result = await unlockSearchNames(request);
        expect(request.requestPage).toHaveBeenCalledWith(1);
        expect(result?.names.slice(0, 10)).toEqual(request.names);
        expect(result?.names.slice(10, 30)).toEqual(rows(0, 20));
        expect(request.confirm).toHaveBeenCalledWith(20);
        expect(request.deduct).toHaveBeenCalledTimes(1);
        expect(request.deduct).toHaveBeenCalledWith(rows(0, 20));
    });

    test('uses fully loaded rows without another request', async () => {
        const request = { ...setup(), loadedPage: 1, names: rows(0, 50) };
        const result = await unlockSearchNames(request);
        expect(result?.unlockCount).toBe(20);
        expect(request.requestPage).not.toHaveBeenCalled();
        expect(request.deduct).toHaveBeenCalledTimes(1);
    });

    test('only confirms the remaining distinct names on the last page', async () => {
        const request = { ...setup(), visibleCount: 70, loadedPage: 2, names: rows(0, 75) };
        const result = await unlockSearchNames(request);
        expect(request.confirm).toHaveBeenCalledWith(5);
        expect(result?.unlockCount).toBe(5);
        expect(request.deduct).toHaveBeenCalledTimes(1);
    });

    test.each([
        { filtersReady: false }, { isLoadingNames: true }, { namesError: 'network' },
        { dataSource: 'fallback' as const }, { dataSource: undefined }, { visibleCount: 75 },
    ])('does not use stale or unavailable rows %o', async status => {
        const request = { ...setup(), ...status };
        expect(await unlockSearchNames(request)).toBeNull();
        expect(request.requestPage).not.toHaveBeenCalled();
        expect(request.confirm).not.toHaveBeenCalled();
        expect(request.deduct).not.toHaveBeenCalled();
    });

    test.each<[string, ReturnType<typeof page>]>([
        ['fallback', { ...page(), dataSource: 'fallback' as const }],
        ['changed total', page(1, 74)],
        ['wrong page', page(2)],
        ['repeated page', { ...page(), page: 0 }],
        ['missing rows even though enough remain to unlock', { ...page(), data: rows(0, 49) }],
        ['duplicate rows', { ...page(), data: [...rows(0, 49), ...rows(0, 1)] }],
        ['missing day information', { ...page(), data: [...rows(0, 49), { ...rows(49, 1)[0], suitableDays: ['?'] }] }],
    ])('does not charge for a bad response (%s)', async (_reason, response) => {
        const request = setup();
        request.requestPage.mockResolvedValue(response);
        await expect(unlockSearchNames(request)).rejects.toThrow();
        expect(request.requestPage).toHaveBeenCalledTimes(1);
        expect(request.confirm).not.toHaveBeenCalled();
        expect(request.deduct).not.toHaveBeenCalled();
    });

    test('blocks duplicate rows in the hydrated snapshot', async () => {
        const request = { ...setup(), loadedPage: 1, names: [...rows(0, 49), ...rows(0, 1)] };
        await expect(unlockSearchNames(request)).rejects.toThrow();
        expect(request.deduct).not.toHaveBeenCalled();
    });

    test('does not charge when page two repeats already loaded names', async () => {
        const request = { ...setup(), visibleCount: 50, loadedPage: 1, names: rows(0, 50) };
        request.requestPage.mockResolvedValue({ ...page(2), data: rows(49, 25) });
        await expect(unlockSearchNames(request)).rejects.toThrow();
        expect(request.deduct).not.toHaveBeenCalled();
    });

    test('stops after a network error', async () => {
        const request = setup();
        request.requestPage.mockRejectedValue(new Error('offline'));
        await expect(unlockSearchNames(request)).rejects.toThrow('offline');
        expect(request.deduct).not.toHaveBeenCalled();
    });

    test('discards a page arriving after a filter change', async () => {
        const request = setup();
        request.requestPage.mockImplementation(async () => {
            request.isCurrent.mockReturnValue(false);
            return page();
        });
        expect(await unlockSearchNames(request)).toBeNull();
        expect(request.confirm).not.toHaveBeenCalled();
        expect(request.deduct).not.toHaveBeenCalled();
    });

    test('rechecks the active filters after confirmation', async () => {
        const request = setup();
        request.confirm.mockImplementation(async () => {
            request.isCurrent.mockReturnValue(false);
            return true;
        });
        expect(await unlockSearchNames(request)).toBeNull();
        expect(request.deduct).not.toHaveBeenCalled();
    });

    test('cancellation leaves credits untouched', async () => {
        const request = setup();
        request.confirm.mockResolvedValue(false);
        expect(await unlockSearchNames(request)).toBeNull();
        expect(request.deduct).not.toHaveBeenCalled();
    });
});
