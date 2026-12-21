import { shopGuideLinks } from '../shopGuideLinks';
import { shopProducts } from '../shopProducts';
import { braceletGuides } from './bracelets';
import { decorGuides } from './decor';
import { numberGuides } from './numbers';
import type { ShopGuide } from './types';

const guides: ShopGuide[] = [...braceletGuides, ...numberGuides, ...decorGuides];
const productsById = new Map(shopProducts.map(product => [product.id, product]));

// Resolve the editorial notes against the catalog once, without copying prices or affiliate URLs.
export const shopGuides = Object.values(shopGuideLinks).map(({ slug, label }) => {
    const guide = guides.find(entry => entry.slug === slug);
    if (!guide?.comparisons.length) throw new Error(`Missing guide or product for /shop/${slug}`);
    const comparisons = guide.comparisons.map(({ id, ...notes }) => {
        const product = productsById.get(id);
        if (!product || shopGuideLinks[product.category].slug !== guide.slug) {
            throw new Error(`Unknown or misplaced product ${id} in /shop/${guide.slug}`);
        }
        return { ...notes, product };
    });
    return { ...guide, label, comparisons };
});
