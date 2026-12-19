import { expect, test } from 'vitest';
import { getArticleThumbnail } from './articleThumbnails';

test('matches encoded local covers and advertises actual widths, including smaller originals', () => {
    expect(getArticleThumbnail('/images/articles/ชื่อ%20ดี.webp', {
        '/images/articles/ชื่อ ดี.webp': [['small', 480], ['large', 692]],
    })).toEqual({
        src: '/article-cards/small.webp',
        srcSet: '/article-cards/small.webp 480w, /article-cards/large.webp 692w',
    });
});

test('keeps unlisted, malformed, remote and versioned covers on their original loader', () => {
    for (const src of ['/images/articles/a.webp', '/images/articles/%xx', 'https://example.com/a.webp', '/images/articles/a.webp?v=2']) {
        expect(getArticleThumbnail(src, {})).toBeNull();
    }
});
