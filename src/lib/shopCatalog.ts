import type { ShopProduct } from '@/data/shopProducts';

export type ShopOrder = 'curated' | 'low' | 'high';

export function selectProducts(products: readonly ShopProduct[], category: string, order: ShopOrder) {
    const selected = products.filter(item => category === 'all' || item.category === category);
    if (order === 'low') selected.sort((a, b) => a.price - b.price);
    if (order === 'high') selected.sort((a, b) => b.price - a.price);
    return selected;
}
