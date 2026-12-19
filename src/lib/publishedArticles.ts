import { unstable_cache } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { articleCatalog, isEditorialArticle, resolveArticle, type PublishedArticleRow } from './articlePublication';

function publicClient() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    return url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
}

// Cache only public card fields. The deployed schema has no cover_image_alt column.
const fetchSummaryRows = unstable_cache(async (): Promise<PublishedArticleRow[]> => {
    const db = publicClient();
    if (!db) return [];
    const { data, error } = await db.from('articles')
        .select('id, slug, title, excerpt, cover_image, date, author, category, keywords, meta_title, meta_description, date_modified')
        .eq('is_published', true)
        .neq('content', '');
    if (error) throw error;
    return data;
}, ['published-article-cards-v2'], { revalidate: 86400, tags: ['articles'] });

export async function getPublishedArticles() {
    const rows = await fetchSummaryRows().catch(error => {
        console.error('Could not load published articles', error);
        return [];
    });
    return articleCatalog(rows).sort((a, b) => articleTimestamp(b.date) - articleTimestamp(a.date));
}

export async function getPublishedArticle(slug: string) {
    if (isEditorialArticle(slug)) return resolveArticle(slug);
    const db = publicClient();
    if (!db) return resolveArticle(slug);
    const { data, error } = await db.from('articles').select('*')
        .eq('is_published', true).eq('slug', slug).maybeSingle();
    if (error) console.error('Could not load published article', slug, error.code);
    return resolveArticle(slug, error ? null : data);
}

const months = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];

export function articleTimestamp(value: string) {
    const [day, month, year] = value.trim().split(/\s+/);
    const index = months.indexOf(month);
    const time = index >= 0 ? Date.UTC(Number(year) - 543, index, Number(day)) : Date.parse(value);
    return Number.isFinite(time) ? time : 0;
}
