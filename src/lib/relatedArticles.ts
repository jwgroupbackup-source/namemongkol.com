import type { Article } from '@/data/articles';
import { ARTICLE_REDIRECT_MAP, isRedirectedArticleSlug } from './articleRedirects';

const CARD_LIMIT = 3;

// Prioritize specific follow-up questions before broader links from the article metadata.
const readingPaths = new Map<string, string[]>([
    ['history-of-thai-naming-tradition', ['naming-style-evolution-5-generations', 'palmistry-history-science-culture']],
    ['monday-girl-names-2569-no-sara', ['monday-girl-names-2569-no-vowels-meaning', 'girl-names-2569-auspicious-modern']],
    ['monday-girl-names-2569-no-vowels-meaning', ['monday-girl-names-2569-no-sara', 'thaksa-pakorn-naming-guide']],
    ['100-auspicious-women-names-2026', ['girl-names-2569-50-auspicious', 'free-name-analysis-numerology-guide']],
    ['girl-names-2569-auspicious-modern', ['monday-girl-names-2569-no-sara', 'girl-names-2569-50-auspicious']],
    ['naming-tips-2026-year-of-horse', ['thai-chinese-naming-bazi-five-elements', 'boy-names-2569-50-auspicious']],
    ['boy-names-wednesday-night-2569', ['sunday-boy-names-2569-avoid-kalakini', 'thaksa-pakorn-naming-guide']],
    ['sunday-boy-names-2569-avoid-kalakini', ['boy-names-wednesday-night-2569', 'forbidden-letters-kalakini']],
    ['auspicious-names-by-birthday-2026', ['monday-girl-names-2569-no-sara', 'sunday-boy-names-2569-avoid-kalakini']],
    ['naming-baby-year-of-horse-2569', ['thai-naming-stats-2025-popular-initials', '4-pillars-of-naming']],
    ['lucky-names-for-2026-grade-a-plus', ['free-999-auspicious-names-2568', 'top-20-popular-thai-names-numerology-analysis']],
    ['nickname-kalakini-effect', ['131-grade-a-auspicious-digital-nicknames', 'real-name-nickname-numerology']],
    ['baby-naming-guide-2569', ['what-is-name-analysis', '4-pillars-of-naming']],
    ['change-name-destiny-tuning-2569', ['change-auspicious-name-checklist-numerology-thaksa-ayatana-surname', 'power-of-naming-analysis']],
    ['what-is-ayatana-6', ['power-of-naming-analysis', 'change-auspicious-name-checklist-numerology-thaksa-ayatana-surname']],
    ['thai-chinese-naming-bazi-five-elements', ['baby-naming-guide-2569', 'thai-naming-stats-2025-popular-initials']],
    ['case-study-khemanit-name-analysis', ['supajee-suthampun-numerology-a-plus', 'love-pattranite-name-analysis']],
    ['supajee-suthampun-numerology-a-plus', ['case-study-khemanit-name-analysis']],
    ['love-pattranite-name-analysis', ['fourth-nattawat-name-analysis']],
    ['fourth-nattawat-name-analysis', ['nanon-korapat-name-analysis']],
    ['nanon-korapat-name-analysis', ['love-pattranite-name-analysis']],
    ['numerology-0-9-power-guide', ['micro-analysis-lucky-number-pairs', 'namemongkol-number-pairs']],
    ['most-accurate-phone-number-analysis-2026', ['lucky-phone-numbers-guide-2569', 'auspicious-phone-number-guide-2026', 'unfavorable-love-numbers-guide']],
    ['lucky-numbers-2569-guide', ['auspicious-colors-2569-guide', 'caishen-wallpaper-free-download']],
    ['auspicious-phone-number-guide-2026', ['unfavorable-love-numbers-guide', 'lucky-phone-numbers-guide-2569']],
    ['lucky-phone-numbers-guide-2569', ['most-accurate-phone-number-analysis-2026', 'unfavorable-love-numbers-guide']],
    ['pet-names', ['lucky-cat-names-by-birthday-2026', '17-auspicious-thai-cats-2569']],
    ['17-auspicious-thai-cats-2569', ['pet-names', 'lucky-cat-names-by-birthday-2026']],
    ['auspicious-colors-2569-guide', ['lucky-numbers-2569-guide', 'caishen-wallpaper-free-download', '17-auspicious-thai-cats-2569']],
    ['131-grade-a-auspicious-digital-nicknames', ['nickname-kalakini-effect', 'real-name-nickname-numerology']],
]);

export function getRelatedArticles(article: Article, pool: readonly Article[]): Article[] {
    const available = new Map(pool
        .filter(candidate => candidate.slug !== article.slug && !isRedirectedArticleSlug(candidate.slug))
        .map(candidate => [candidate.slug, candidate]));
    const result: Article[] = [];

    for (const requested of [...(readingPaths.get(article.slug) ?? []), ...(article.relatedSlugs ?? [])]) {
        const slug = ARTICLE_REDIRECT_MAP[requested] ?? requested;
        const candidate = available.get(slug);
        if (!candidate) continue;
        result.push(candidate);
        available.delete(slug);
        if (result.length === CARD_LIMIT) return result;
    }

    // Rank once per candidate, keeping the pool order for ties.
    const keywords = new Set((article.keywords ?? []).map(keyword => keyword.toLowerCase()));
    const matches = Array.from(available.values(), candidate => ({
        candidate,
        sameCategory: Boolean(article.category && candidate.category === article.category),
        overlap: (candidate.keywords ?? []).filter(keyword => keywords.has(keyword.toLowerCase())).length,
    }))
        .filter(match => match.sameCategory || match.overlap)
        .sort((a, b) => Number(b.sameCategory) - Number(a.sameCategory) || b.overlap - a.overlap);

    return result.concat(matches.slice(0, CARD_LIMIT - result.length).map(match => match.candidate));
}
