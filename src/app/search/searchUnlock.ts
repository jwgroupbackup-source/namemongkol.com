import { thaksaConfig } from '@/data/thaksa';
import { mergeUniqueNames } from './letterPreviews';
import { SEARCH_UNLOCK_COUNT } from '@/lib/searchPurchase';

const PAGE_SIZE = 50;
const INCOMPLETE = 'โหลดรายชื่อชุดถัดไปไม่ครบ กรุณาลองใหม่อีกครั้ง';

type Row = { name: string; numerology: number; suitableDays: string[] };
type SearchPage<T> = {
    dataSource?: 'database' | 'fallback';
    data: T[];
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
};
type SearchStatus = {
    filtersReady: boolean;
    isLoadingNames: boolean;
    namesError: string | null;
    dataSource?: 'database' | 'fallback';
};

export function canUnlockSearch(status: SearchStatus) {
    return status.filtersReady && !status.isLoadingNames && !status.namesError && status.dataSource === 'database';
}

function assertUniqueRows(rows: Row[]) {
    const seen = new Set<string>();
    for (const row of rows) {
        const key = typeof row?.name === 'string' ? row.name.trim().normalize() : '';
        if (!key || seen.has(key) || !Number.isFinite(row.numerology)
            || !Array.isArray(row.suitableDays) || row.suitableDays.some(day => !Object.hasOwn(thaksaConfig, day))) {
            throw new Error(INCOMPLETE);
        }
        seen.add(key);
    }
}

// Validate before caching too, so a retry can actually fetch a repaired page.
export function assertCompleteSearchPage(result: SearchPage<Row>, page: number) {
    const { total, totalPages, pageSize, data } = result;
    if (result.dataSource !== 'database' || result.page !== page || pageSize !== PAGE_SIZE
        || !Number.isSafeInteger(total) || total < 0 || totalPages !== Math.max(1, Math.ceil(total / PAGE_SIZE))
        || page > totalPages || data.length !== Math.min(PAGE_SIZE, total - (page - 1) * PAGE_SIZE)) {
        throw new Error(INCOMPLETE);
    }
    assertUniqueRows(data);
}

type UnlockRequest<T> = SearchStatus & {
    names: T[];
    visibleCount: number;
    loadedPage: number;
    total: number;
    totalPages: number;
    isCurrent: () => boolean;
    requestPage: (page: number) => Promise<SearchPage<T>>;
    confirm: (count: number) => Promise<boolean>;
    deduct: (batch: T[]) => PromiseLike<{ error: { message: string } | null }>;
};

export async function unlockSearchNames<T extends Row>(request: UnlockRequest<T>) {
    const { visibleCount, total, totalPages, isCurrent } = request;
    if (!canUnlockSearch(request) || !isCurrent() || visibleCount >= total) return null;

    let { names, loadedPage } = request;
    const unlockCount = Math.min(SEARCH_UNLOCK_COUNT, total - visibleCount);
    if (!Number.isSafeInteger(total) || totalPages !== Math.ceil(total / PAGE_SIZE)
        || !Number.isSafeInteger(loadedPage) || loadedPage < 0 || loadedPage > totalPages
        || names.length < Math.max(visibleCount, Math.min(total, loadedPage * PAGE_SIZE)) || names.length > total) {
        throw new Error(INCOMPLETE);
    }
    assertUniqueRows(names);

    while (names.length < visibleCount + unlockCount && loadedPage < totalPages) {
        const result = await request.requestPage(loadedPage + 1);
        if (!isCurrent()) return null;
        assertCompleteSearchPage(result, loadedPage + 1);
        if (result.total !== total) throw new Error(INCOMPLETE);

        // The ten featured names may also occur on any canonical page.
        names = mergeUniqueNames(names, result.data);
        loadedPage = result.page;
        if (names.length < Math.min(total, loadedPage * PAGE_SIZE) || names.length > total) throw new Error(INCOMPLETE);
        assertUniqueRows(names);
    }

    if (names.length < visibleCount + unlockCount) throw new Error(INCOMPLETE);
    if (!await request.confirm(unlockCount) || !isCurrent()) return null;
    const { error } = await request.deduct(names.slice(visibleCount, visibleCount + unlockCount));
    return { names, loadedPage, unlockCount, error };
}
