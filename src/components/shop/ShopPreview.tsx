import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { shopProducts } from '@/data/shopProducts';
import { ProductLink, ShopNotice } from './ProductLink';
import styles from './products.module.css';

export function ShopPreview() {
    return (
        <section className={styles.home} aria-labelledby="shop-preview-title">
            <div className={styles.shelf}>
                <div className={styles.head}>
                    <h2 id="shop-preview-title">สินค้าสายมูแนะนำ</h2>
                    <Link href="/shop" prefetch={false} data-track="funnel.shop.home.open">
                        ดูทั้งหมด {shopProducts.length} ชิ้น <ArrowRight aria-hidden="true" size={18} />
                    </Link>
                </div>
                <ul className={styles.picks}>
                    {shopProducts.slice(0, 3).map(product => (
                        <li key={product.id}><ProductLink placement="home" product={product} /></li>
                    ))}
                </ul>
                <ShopNotice />
            </div>
        </section>
    );
}
