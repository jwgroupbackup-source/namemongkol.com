import { ARTICLE_REDIRECT_MAP, isRedirectedArticleSlug } from './articleRedirects';

function visibleText(value?: string | null) {
    return (value ?? '')
        .replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
        .replace(/<[^>]*>|&nbsp;|&#160;|&#x0*a0;|[\u200b-\u200d\ufeff]/gi, ' ')
        .replace(/\s+/g, ' ').trim();
}

export function isArticlePlaceholder(slug: string, value?: string | null) {
    const text = visibleText(value);
    return !text || text === slug.trim();
}

/** The route supplies the page heading. Keep imported headings and anchors in the body. */
export function normalizeArticleBody(html: string) {
    return html
        .replace(/<(\/?)h1(?=[\s>])/gi, '<$1h2')
        .replace(/(\shref=["']\/articles\/)([^/?#"'\s]+)\/?(?=[?#"'])/gi, (original, prefix, slug) => {
            try {
                const key = decodeURIComponent(slug);
                return isRedirectedArticleSlug(key) ? prefix + ARTICLE_REDIRECT_MAP[key] : original;
            } catch {
                return original;
            }
        });
}
