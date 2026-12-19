import Image from 'next/image';
import { ArrowUpRight } from 'lucide-react';
import type { ShopProduct } from '@/data/shopProducts';
import styles from './products.module.css';

const prices = new Intl.NumberFormat('th-TH');

export function ProductLink({ product, placement, eager = false }: {
    product: ShopProduct;
    placement: 'home' | 'catalog' | 'related';
    eager?: boolean;
}) {
    return (
        <a
            href={product.affiliate}
            target="_blank"
            rel="sponsored nofollow noopener noreferrer"
            data-track={`funnel.shop.${placement}.${product.id}.outbound`}
            className={styles.product}
            data-placement={placement}
        >
            <Image
                className={styles.cover}
                src={`/shop/${product.id}.webp`}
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
                <span className={styles.action}>ดูที่ Shopee <ArrowUpRight size={16} aria-hidden="true" /></span>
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
