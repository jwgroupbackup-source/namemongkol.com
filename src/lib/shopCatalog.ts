import type { ShopProduct } from '@/data/shopProducts';

export type ShopOrder = 'curated' | 'low' | 'high';

export function productCover(product: ShopProduct) {
    return `/shop/${product.id}.webp`;
}

export function nextPickStart(start: number, direction: 1 | -1, count: number) {
    return count ? (start + direction * 2 + count) % count : 0;
}

export function getHomePicks(products: readonly ShopProduct[], start: number) {
    return Array.from({ length: Math.min(9, products.length) }, (_, i) => products[(start + i) % products.length]);
}

export function selectProducts(products: readonly ShopProduct[], category: string, order: ShopOrder) {
    const selected = products.filter(item => category === 'all' || item.category === category);
    if (order === 'low') selected.sort((a, b) => a.price - b.price);
    if (order === 'high') selected.sort((a, b) => b.price - a.price);
    return selected;
}
