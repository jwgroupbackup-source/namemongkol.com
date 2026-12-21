import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { shopProducts } from '@/data/shopProducts';
import { ProductLink, ShopNotice } from './ProductLink';
import { GuideLink } from './GuideLink';
import styles from './products.module.css';

// One curated, page-specific suggestion. No member or analysis data goes into the URL.
const picks = {
    aura: '17420058911',
    finance: '3554225426',
    horses: '23054434227',
    colors: '23731816461',
} as const;

export function RelatedProduct({ topic }: { topic: keyof typeof picks }) {
    const product = shopProducts.find(item => item.id === picks[topic]);
    if (!product) return null;
    return (
        <aside className={styles.related} aria-label="สินค้าที่เกี่ยวข้องจาก Shopee">
            <div className={styles.head}>
                <strong>สินค้าที่เกี่ยวข้อง</strong>
                <Link href="/shop" prefetch={false} data-track="funnel.shop.related.open">
                    ดูทั้งหมด <ArrowRight size={16} aria-hidden="true" />
                </Link>
            </div>
            <ProductLink product={product} placement="related" />
            <GuideLink category={product.category} />
            <ShopNotice />
        </aside>
    );
}
