'use client';

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Eye } from 'lucide-react';
import { trackArticleView } from '@/lib/analytics';

type ArticleViewCounts = Record<string, number>;

type ArticleViewStatsContextValue = {
    counts: ArticleViewCounts;
    loading: boolean;
};

const ArticleViewStatsContext = createContext<ArticleViewStatsContextValue | null>(null);

async function fetchArticleViewCounts(slugs: string[]): Promise<ArticleViewCounts> {
    if (slugs.length === 0) return {};

    const params = new URLSearchParams();
    slugs.forEach((slug) => params.append('slug', slug));

    const response = await fetch(`/api/articles/views?${params.toString()}`);
    if (!response.ok) return {};

    const payload = await response.json() as { counts?: ArticleViewCounts };
    return payload.counts ?? {};
}

function formatViewCount(value: number | null) {
    if (value === null) return '—';
    return new Intl.NumberFormat('th-TH').format(value);
}

function getCounterClasses(variant: 'card' | 'detail') {
    if (variant === 'detail') {
        return 'inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 shadow-sm';
    }

    return 'inline-flex min-h-8 items-center gap-1.5 rounded-full border border-amber-400/30 bg-slate-950/70 px-2.5 py-1 text-[10px] font-semibold text-amber-300 shadow-sm';
}

export function ArticleViewStatsProvider({ slugs, children }: { slugs: string[]; children: ReactNode }) {
    const uniqueSlugs = useMemo(() => Array.from(new Set(slugs.filter(Boolean))), [slugs]);
    const [counts, setCounts] = useState<ArticleViewCounts>({});
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let mounted = true;

        fetchArticleViewCounts(uniqueSlugs)
            .then((nextCounts) => {
                if (mounted) setCounts(nextCounts);
            })
            .catch(() => {
                if (mounted) setCounts({});
            })
            .finally(() => {
                if (mounted) setLoading(false);
            });

        return () => {
            mounted = false;
        };
    }, [uniqueSlugs]);

    return (
        <ArticleViewStatsContext.Provider value={{ counts, loading }}>
            {children}
        </ArticleViewStatsContext.Provider>
    );
}

export function ArticleViewCounter({
    slug,
    variant = 'card',
    className = '',
}: {
    slug: string;
    variant?: 'card' | 'detail';
    className?: string;
}) {
    const context = useContext(ArticleViewStatsContext);
    const rawCount = context?.counts[slug];
    const isLoading = context?.loading ?? false;
    const count = typeof rawCount === 'number' ? rawCount : null;
    const label = variant === 'detail'
        ? `คนอ่าน ${formatViewCount(count)} ครั้ง`
        : `อ่าน ${formatViewCount(count)}`;

    return (
        <span
            className={`${getCounterClasses(variant)} ${className}`}
            aria-label={isLoading && count === null ? 'กำลังโหลดสถิติคนอ่าน' : label}
            title={isLoading && count === null ? 'กำลังโหลดสถิติคนอ่าน' : label}
        >
            <Eye size={variant === 'detail' ? 14 : 12} aria-hidden="true" />
            <span>{variant === 'detail' ? label : `อ่าน ${formatViewCount(count)}`}</span>
        </span>
    );
}

export function ArticleViewTracker({ slug }: { slug: string }) {
    const [counts, setCounts] = useState<ArticleViewCounts>({});
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let mounted = true;

        const initial = fetchArticleViewCounts([slug]).catch((): ArticleViewCounts => ({}));
        void initial.then(nextCounts => {
            if (!mounted) return;
            setCounts(nextCounts);
            setLoading(false);
        });
        // Start both requests in parallel. A slow initial count must not replace
        // the increment when the write acknowledgement arrives first.
        void Promise.all([initial, trackArticleView(slug)]).then(([baseline, stored]) => {
            if (!mounted || !stored || typeof baseline[slug] !== 'number') return;
            setCounts({ [slug]: baseline[slug] + 1 });
        });
        return () => { mounted = false; };
    }, [slug]);

    return (
        <ArticleViewStatsContext.Provider value={{ counts, loading }}>
            <ArticleViewCounter slug={slug} variant="detail" />
        </ArticleViewStatsContext.Provider>
    );
}
