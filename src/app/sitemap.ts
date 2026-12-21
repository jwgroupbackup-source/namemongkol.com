import { FINANCE_WALLPAPERS } from '@/data/financeWallpapers';
import { MetadataRoute } from 'next';
import { getPublishedArticles } from '@/lib/publishedArticles';
import { siteUrl } from '@/lib/seo';
import { isRedirectedArticleSlug } from '@/lib/articleRedirects';
import { getPublishedNicknameCollections } from '@/lib/nicknameCollections';
import { getMeaningDiscoveryNames } from '@/lib/nameMeaningCatalog';
import { shopGuides } from '@/data/shopGuides';
import { productCover } from '@/lib/shopCatalog';

export const revalidate = 86400;

const toDate = (value: string | Date | null | undefined) => {
    if (!value) return undefined;
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? undefined : parsed;
};

export function dedupeSitemapEntries(entries: MetadataRoute.Sitemap): MetadataRoute.Sitemap {
    return Array.from(new Map(entries.map((entry) => [entry.url, entry])).values());
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const baseUrl = siteUrl;

    const routes = [
        '',
        '/name-check',
        '/meaning',
        '/compare-names',
        '/about',
        '/methodology',
        '/celebrity-names',
        '/celebrity-names/editorial-policy',
        '/articles',
        '/name-analysis',
        '/name-generator',
        '/pet-name',
        '/pet-name/dog',
        '/pet-name/cat',
        '/phone-analysis',
        '/premium-analysis',
        '/aura-analysis',
        '/premium-search',
        '/privacy',
        '/reviews',
        '/search',
        '/nicknames',
        '/names',
        '/names/girls',
        '/names/girls/by-birthday',
        '/names/girls/english-names',
        '/names/girls/nicknames',
        '/names/boys',
        '/names/boys/by-birthday',
        '/names/boys/english-names',
        '/names/boys/nicknames',
        '/terms',
        '/palm-analysis',
        '/wallpapers',
        '/wallpapers/custom',
        '/shop',
    ];

    const staticUrls: MetadataRoute.Sitemap = routes.map((path) => ({
        url: `${baseUrl}${path}`,
    }));

    const meaningUrls: MetadataRoute.Sitemap = (await getMeaningDiscoveryNames()).map((entry) => ({
        url: `${baseUrl}${entry.path}`,
    }));

    const wallpaperDays = ['sunday', 'monday', 'tuesday', 'wednesday', 'wednesday_night', 'thursday', 'friday', 'saturday'];
    const wallpaperZodiac = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'];

    const wallpaperCategoryUrls: MetadataRoute.Sitemap = [
        ...wallpaperDays.map((day) => ({
            url: `${baseUrl}/wallpapers/day/${day}`,
        })),
        { url: `${baseUrl}/wallpapers/zodiac` },
        ...wallpaperZodiac.map((sign) => ({
            url: `${baseUrl}/wallpapers/zodiac/${sign}`,
        })),
        { url: `${baseUrl}/wallpapers/intent/finance`, images: FINANCE_WALLPAPERS.map(product => `${baseUrl}${product.preview}`) },
        { url: `${baseUrl}/wallpapers/intent/love` },
        { url: `${baseUrl}/wallpapers/intent/work` },
    ];

    const namingDayUrls: MetadataRoute.Sitemap = [
        ...['boys', 'girls'].flatMap((gender) => wallpaperDays
            .filter((day) => !(gender === 'girls' && day === 'monday'))
            .map((day) => ({
            url: `${baseUrl}/names/${gender}/by-birthday/${day}`,
        }))),
    ];

    const namingOverviewUrls: MetadataRoute.Sitemap = wallpaperDays.map((day) => ({
        url: `${baseUrl}/names/by-birthday/${day}`,
    }));

    const articleUrls: MetadataRoute.Sitemap = (await getPublishedArticles())
        .filter(article => !isRedirectedArticleSlug(article.slug))
        .map(article => ({
            url: `${baseUrl}/articles/${encodeURIComponent(article.slug)}`,
            lastModified: toDate(article.dateModified || article.date),
        }));

    return dedupeSitemapEntries([
        ...staticUrls,
        ...shopGuides.map(({ slug, comparisons }) => ({
            url: `${baseUrl}/shop/${slug}`,
            images: comparisons.map(({ product }) => `${baseUrl}${productCover(product)}`),
        })),
        ...getPublishedNicknameCollections().map(collection => ({ url: `${baseUrl}${collection.path}` })),
        ...meaningUrls,
        ...wallpaperCategoryUrls,
        ...namingOverviewUrls,
        ...namingDayUrls,
        ...articleUrls,
    ]);
}
