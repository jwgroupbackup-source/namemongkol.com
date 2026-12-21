import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { getShopRecommendations, type RecommendationContext } from '@/lib/shopRecommendations';
import { ProductLink, ShopNotice } from './ProductLink';
import { GuideLink } from './GuideLink';
import styles from './products.module.css';

export function ShopRecommendations(context: RecommendationContext) {
    const { prefix, title, hint, products } = getShopRecommendations(context);
    if (!products.length) return null;

    return (
        <aside className={styles.recommendations} aria-label={(prefix ?? '') + title}>
            <div className={styles.head}>
                <h2>{prefix}<span>{title}</span></h2>
                <Link href="/shop" prefetch={false} data-track={`funnel.shop.${context.placement}.open`}>
                    ดูทั้งหมด <ArrowRight aria-hidden="true" size={16} />
                </Link>
            </div>
            <p className={styles.hint}>{hint}</p>
            <ul className={styles.pair}>
                {products.map(product => (
                    <li key={product.id}>
                        <ProductLink placement={context.placement} product={product} />
                    </li>
                ))}
            </ul>
            <GuideLink category={products[0].category} />
            <ShopNotice />
        </aside>
    );
}
