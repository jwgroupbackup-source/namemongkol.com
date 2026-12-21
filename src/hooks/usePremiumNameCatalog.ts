'use client';

import { useEffect, useState } from 'react';
import { PREMIUM_FREE_PREVIEW_COUNT } from '@/app/premium-search/premiumSearchUtils';
import { buildPremiumNameCatalog } from '@/lib/premiumNameCatalog';
import type { PremiumNameData, PremiumNameDetailInput } from '@/utils/premiumDataParser';

const EMPTY_NAMES: PremiumNameData[] = [];
// The dev server compiles API handlers on the first request.
const CATALOG_TIMEOUT_MS = process.env.NODE_ENV === 'development' ? 30_000 : 10_000;
export const PREMIUM_BATCH_SIZE = 20;

function isValidPremiumName(row: PremiumNameDetailInput) {
    if (typeof row?.name !== 'string' || !row.name || /[\s\u200b-\u200d\ufeff]/u.test(row.name)) return false;
    const variants = row.pronunciationVariants;
    return variants == null || (Array.isArray(variants) && variants.every(value => typeof value === 'string'));
}

export function parsePremiumCatalog(payload: unknown) {
    const response = payload as {
        success?: boolean;
        data?: PremiumNameDetailInput[];
        total?: number;
        latestAddedAt?: unknown;
    } | null;
    if (response?.success !== true || !Array.isArray(response.data) || response.total !== response.data.length) {
        throw new Error('Incomplete premium catalog');
    }
    const details = response.data;
    if (!details.every(isValidPremiumName)) {
        throw new Error('Invalid premium name');
    }
    // The parser deduplicates names. A mismatch means the paid set is unreliable.
    const names = buildPremiumNameCatalog(details);
    if (names.length !== details.length || names.some((item, i) => item.name !== details[i].name)) {
        throw new Error('Premium catalog membership mismatch');
    }
    return { names, latestAddedAt: typeof response.latestAddedAt === 'string' ? response.latestAddedAt : null };
}

export function getPremiumUnlockOffer(names: PremiumNameData[], unlockedCount: number) {
    const visibleCount = Math.min(names.length, unlockedCount + PREMIUM_BATCH_SIZE);
    const additionalCount = visibleCount - Math.max(unlockedCount, PREMIUM_FREE_PREVIEW_COUNT);
    if (additionalCount <= 0) return null;
    return { visibleCount, additionalCount, unlockedNames: names.slice(0, visibleCount) };
}

export function usePremiumNameCatalog() {
    const [catalog, setCatalog] = useState<ReturnType<typeof parsePremiumCatalog> | null>(null);
    const [loading, setLoading] = useState(true);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        let active = true;
        const timeoutId = window.setTimeout(() => controller.abort(), CATALOG_TIMEOUT_MS);

        async function loadCatalog() {
            try {
                const response = await fetch('/api/public/premium-names', { signal: controller.signal });
                if (!response.ok) throw new Error(`Premium catalog HTTP ${response.status}`);
                const payload: unknown = await response.json();
                if (active && !controller.signal.aborted) setCatalog(parsePremiumCatalog(payload));
            } catch (error) {
                if (active) setCatalog(null);
                if (active && !controller.signal.aborted) {
                    // A failed request is recoverable via the inline retry button.
                    console.warn('Premium catalog unavailable:', error);
                }
            } finally {
                window.clearTimeout(timeoutId);
                if (active) setLoading(false);
            }
        }

        void loadCatalog();
        return () => {
            active = false;
            window.clearTimeout(timeoutId);
            controller.abort();
        };
    }, [attempt]);

    return {
        names: catalog?.names ?? EMPTY_NAMES,
        loading,
        publishedCount: catalog?.names.length ?? null,
        latestAddedAt: catalog?.latestAddedAt ?? null,
        retry: () => {
            setLoading(true);
            setAttempt(value => value + 1);
        },
    };
}
