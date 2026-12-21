import { describe, expect, it } from 'vitest';
import { getPremiumUnlockOffer, parsePremiumCatalog } from './usePremiumNameCatalog';

const data = Array.from({ length: 41 }, (_, i) => ({ name: 'ก' + String.fromCharCode(0x0e01 + i) }));
const catalog = { success: true, data, total: data.length };

describe('premium search catalog integrity', () => {
    it.each([
        null,
        { ...catalog, success: false },
        { ...catalog, total: undefined },
        { ...catalog, total: 42 },
        { ...catalog, data: [null], total: 1 },
        { ...catalog, data: [{ name: ' ' }], total: 1 },
        { ...catalog, data: [{ name: 'กชกร\nกมล' }], total: 1 },
        { ...catalog, data: [{ name: 'กชกร', pronunciationVariants: 'invalid' }], total: 1 },
        { ...catalog, data: [data[0], data[0]], total: 2 },
    ])('rejects failed, incomplete or invalid payload %#', payload => {
        expect(() => parsePremiumCatalog(payload)).toThrow();
    });

    it('distinguishes a successfully loaded empty catalog from a request failure', () => {
        expect(parsePremiumCatalog({ success: true, total: 0, data: [] }).names).toEqual([]);
    });
});

describe('premium unlock offer', () => {
    const { names } = parsePremiumCatalog(catalog);

    it('offers no purchase when all names are free or already open', () => {
        expect(getPremiumUnlockOffer([], 0)).toBeNull();
        expect(getPremiumUnlockOffer(names.slice(0, 6), 0)).toBeNull();
        expect(getPremiumUnlockOffer(names.slice(0, 7), 7)).toBeNull();
        expect(getPremiumUnlockOffer(names.slice(0, 10), 20)).toBeNull();
    });

    it.each([
        [7, 0, 1, 7],
        [20, 0, 14, 20],
        [27, 20, 7, 27],
        [41, 20, 20, 40],
        [41, 40, 1, 41],
    ])('with %i names and %i previously unlocked, charges for exactly %i more', (total, previous, additionalCount, visibleCount) => {
        const offer = getPremiumUnlockOffer(names.slice(0, total), previous);
        expect(offer).toMatchObject({ additionalCount, visibleCount });
        expect(offer?.unlockedNames).toEqual(names.slice(0, visibleCount));
    });
});
