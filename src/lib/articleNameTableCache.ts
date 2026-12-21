import type { SupabaseClient } from '@supabase/supabase-js';
import { createHash } from 'node:crypto';
import { revalidateTag, unstable_cache } from 'next/cache';
import type { Article } from '@/data/articles';
import { loadArticleNameMeanings } from './articleNameTables';
import { articleNameKeys, hasArticleNameTable, visibleArticleNameRows } from './articleNameTableRows';
import { getWithdrawnNames, nameKey } from './nameVisibility';

export const ARTICLE_NAME_TABLE_TAG = 'article-name-tables';
const slugTag = (slug: string) => `name-table:${slug}`;

// Isolate the data dependency to this slug. Do not attach a site-wide name
// tag to every article or store the full HTML again in the Next data cache.
export async function getVisibleNameArticle(article: Article) {
    if (!hasArticleNameTable(article)) return { article, meanings: [] };
    const { slug } = article;
    const revision = createHash('sha256').update(article.content).digest('hex');
    const { withdrawn, meanings } = await unstable_cache(async () => {
        const [hiddenNames, links] = await Promise.all([
            getWithdrawnNames(),
            loadArticleNameMeanings(slug, async () => (await import('./nameMeaningCatalog')).getMeaningDiscoveryEntries()),
        ]);
        const keys = new Set(articleNameKeys(article));
        return {
            withdrawn: Array.from(keys).filter(key => hiddenNames.has(key)),
            meanings: links.filter(link => keys.has(nameKey(link.name)) && !hiddenNames.has(nameKey(link.name))),
        };
    }, ['article-name-data-v1', slug, revision], { revalidate: 3600, tags: [ARTICLE_NAME_TABLE_TAG, slugTag(slug)] })();
    return { article: visibleArticleNameRows(article, new Set(withdrawn)), meanings };
}

// Resolve affected slugs on the rare editorial change, never on page reads.
// Include repository fallbacks even for articles that also have a DB version.
async function affectedSlugs(db: SupabaseClient, changed: ReadonlySet<string>) {
    const { articles } = await import('@/data/articles');
    const slugs = new Set<string>();
    for (const article of articles) {
        if (hasArticleNameTable(article, changed)) slugs.add(article.slug);
    }
    const batch = 50;
    for (let from = 0; ; from += batch) {
        const { data, error } = await db.from('articles').select('slug, content')
            .eq('is_published', true).ilike('content', '%<table%')
            .order('slug').range(from, from + batch - 1);
        if (error || !data) throw new Error('Article visibility lookup failed');
        for (const article of data) {
            if (article.content && hasArticleNameTable(article, changed)) slugs.add(article.slug);
        }
        if (data.length < batch) return slugs;
    }
}

export async function revalidateNameTableArticles(db: SupabaseClient, names?: readonly string[]) {
    if (names) {
        const changed = new Set(names.map(nameKey).filter(Boolean));
        if (!changed.size) return;
        const slugs = await affectedSlugs(db, changed).catch(() => null);
        if (slugs) {
            for (const slug of slugs) revalidateTag(slugTag(slug), { expire: 0 });
            return;
        }
    }
    // Full replacement or unavailable article index: never keep a withdrawn
    // row just because we couldn't narrow the set of affected tables.
    revalidateTag(ARTICLE_NAME_TABLE_TAG, { expire: 0 });
}
