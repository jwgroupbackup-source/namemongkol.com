import { articles, type Article } from '@/data/articles';
import { celebrityEditorialSlugs } from '@/lib/celebrityNames';
import { isRedirectedArticleSlug } from '@/lib/articleRedirects';
import { applyArticleSearchPresentation } from '@/lib/articleSearchPresentation';
import { isArticlePlaceholder } from '@/lib/articleValidation';
import { NAME_TABLE_ARTICLES } from '@/lib/articleNameTables';

// The name filters and the two illustrated guides rely on the checked-in markup.
const editorialSlugs = new Set([
    ...NAME_TABLE_ARTICLES,
    ...celebrityEditorialSlugs,
    'boy-names-wednesday-night-2569',
    'lucky-names-for-2026-grade-a-plus',
    'forbidden-letters-kalakini',
    'thaksa-pakorn-naming-guide',
]);
const localBySlug = new Map(articles.map(article => [article.slug, article]));

export type PublishedArticleRow = Pick<Article, 'id' | 'slug' | 'title' | 'date'> & {
    excerpt: string | null;
    content?: string | null;
    cover_image: string | null;
    cover_image_alt?: string | null;
    author: string | null;
    category: string | null;
    keywords?: string[] | null;
    meta_title?: string | null;
    meta_description?: string | null;
    date_modified?: string | null;
    related_slugs?: Article['relatedSlugs'] | null;
    toc?: Article['toc'] | null;
    faq_items?: Article['faqItems'] | null;
};

export function isEditorialArticle(slug: string) {
    return editorialSlugs.has(slug) && localBySlug.has(slug);
}

/** A summary deliberately omits content. An explicitly empty body is invalid. */
export function resolveArticle(slug: string, row?: PublishedArticleRow | null): Article | null {
    if (!slug || isRedirectedArticleSlug(slug)) return null;
    const local = localBySlug.get(slug);
    if (!row || row.slug !== slug || isEditorialArticle(slug)
        || isArticlePlaceholder(slug, row.title)
        || ('content' in row && isArticlePlaceholder(slug, row.content))) {
        return local ? applyArticleSearchPresentation(local) : null;
    }

    const cover = row.cover_image?.trim();
    // Both early articles used the same lowercase placeholder. Production paths are case-sensitive.
    const staleAnalysisCover = (slug === 'what-is-name-analysis' || slug === 'namemongkol-number-pairs')
        && cover?.toLowerCase() === '/images/articles/what-is-name-analysis.webp';
    const legacyCover = staleAnalysisCover || cover?.startsWith('/images/article/') || cover?.startsWith('/images/article-');
    const keywords = Array.isArray(row.keywords) ? row.keywords.filter(k => typeof k === 'string') : [];
    return applyArticleSearchPresentation({
        ...local,
        id: row.id,
        slug,
        title: row.title,
        excerpt: isArticlePlaceholder(slug, row.excerpt) ? local?.excerpt ?? '' : row.excerpt!,
        content: row.content ?? '',
        coverImage: legacyCover && local?.coverImage ? local.coverImage : cover || local?.coverImage || '',
        coverImageAlt: row.cover_image_alt || local?.coverImageAlt,
        date: row.date || local?.date || '',
        author: row.author || local?.author || '',
        category: row.category || local?.category || '',
        keywords: keywords.length ? keywords : local?.keywords ?? [],
        metaTitle: row.meta_title || local?.metaTitle,
        metaDescription: row.meta_description || local?.metaDescription,
        relatedSlugs: row.related_slugs?.length ? row.related_slugs : local?.relatedSlugs,
        toc: row.toc?.length ? row.toc : local?.toc,
        faqItems: row.faq_items?.length ? row.faq_items : local?.faqItems,
        dateModified: row.date_modified || local?.dateModified || row.date,
    });
}

export function articleCatalog(rows: readonly PublishedArticleRow[]) {
    const bySlug = new Map(rows.map(row => [row.slug, row]));
    const slugs = new Set([...bySlug.keys(), ...localBySlug.keys()]);
    return Array.from(slugs, slug => resolveArticle(slug, bySlug.get(slug)))
        .filter((article): article is Article => article !== null);
}
