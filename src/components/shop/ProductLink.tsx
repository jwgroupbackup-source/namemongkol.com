import Image from 'next/image';
import { ArrowUpRight } from 'lucide-react';
import type { ShopProduct } from '@/data/shopProducts';
import { productCover } from '@/lib/shopCatalog';
import type { RecommendationPlacement } from '@/lib/shopRecommendations';
import styles from './products.module.css';

const prices = new Intl.NumberFormat('th-TH');

export function ProductLink({ product, placement, eager = false }: {
    product: ShopProduct;
    placement: 'home' | 'catalog' | 'related' | 'guide' | RecommendationPlacement;
    eager?: boolean;
}) {
    const source = placement === 'guide' ? `guide_${product.category}` : placement;
    return (
        <a
            href={product.affiliate}
            target="_blank"
            rel="sponsored nofollow noopener noreferrer"
            data-track={`funnel.shop.${source}.${product.id}.outbound`}
            className={styles.product}
            data-placement={placement}
        >
            <Image
                className={styles.cover}
                src={productCover(product)}
                alt=""
                width={640}
                height={640}
                unoptimized
                loading={eager ? 'eager' : 'lazy'}
            />
            <span className={styles.copy}>
                <strong className={styles.title}>{product.title}</strong>
                <span className={styles.detail}>{product.detail}</span>
            </span>
            <span className={styles.offer}>
                <span className={styles.price}>฿{prices.format(product.price)}</span>
                <span className={styles.action}>
                    <span>ดูที่ Shopee</span>
                    <ArrowUpRight size={16} aria-hidden="true" />
                </span>
            </span>
        </a>
    );
}

export function ShopNotice() {
    return (
        <p className={styles.notice}>
            ราคาอาจเปลี่ยนแปลง ตรวจสอบราคาล่าสุดที่ Shopee{' '}
            <span>เราอาจได้รับค่าคอมมิชชันเมื่อคุณซื้อผ่านลิงก์</span>
        </p>
    );
}
