type ThumbnailManifest = Record<string, [id: string, width: number][]>;
const thumbnails: ThumbnailManifest = JSON.parse(process.env.ARTICLE_CARD_IMAGES || '{}');

export function getArticleThumbnail(src: string, manifest = thumbnails) {
    if (!src.startsWith('/images/articles/')) return null;
    let key: string;
    try {
        key = decodeURIComponent(src);
    } catch {
        return null;
    }
    const variants = manifest[key];
    if (!variants?.length) return null;
    return {
        srcSet: variants.map(([id, width]) => `/article-cards/${id}.webp ${width}w`).join(', '),
        src: `/article-cards/${variants[0][0]}.webp`,
    };
}
