import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { ShopNotice } from '@/components/shop/ProductLink';
import { canonicalUrl } from '@/lib/seo';
import ShopCatalog from './ShopCatalog';
import styles from './shop.module.css';

export const metadata: Metadata = {
    title: 'สินค้าสายมู กำไลหิน แหวนเลขมงคล และของแต่งบ้าน',
    description: 'เลือกสินค้าสายมูที่ NameMongkol คัดจาก Shopee ดูกำไลหินตามวันเกิด แหวนเลข 4289 กระเป๋าสตางค์ และของแต่งบ้านตามหมวดและราคา',
    alternates: { canonical: canonicalUrl('/shop') },
};

export default function ShopPage() {
    return (
        <main className={styles.page}>
            <div className={styles.inner}>
                <nav aria-label="เส้นทางนำทาง" className={styles.breadcrumb}>
                    <Link href="/" prefetch={false}>หน้าหลัก</Link>
                    <ChevronRight aria-hidden="true" size={14} />
                    <span aria-current="page">สินค้าสายมู</span>
                </nav>
                <header className={styles.header}>
                    <h1>สินค้าสายมู</h1>
                    <p>เลือกของที่ชอบตามวันเกิด สี หรือตัวเลข</p>
                    <svg className={styles.stars} viewBox="0 0 250 106" fill="none" aria-hidden="true">
                        <g stroke="currentColor" strokeWidth=".9">
                            <ellipse cx="128" cy="57" rx="104" ry="21" transform="rotate(-17 128 57)" />
                            <circle cx="129" cy="54" r="46" strokeDasharray="1 5" />
                            <circle cx="129" cy="54" r="38" />
                            <path d="M128 22Q133 52 158 54Q132 57 128 87Q125 56 99 54Q124 51 128 22Z" fill="currentColor" />
                            <path d="M107 33L149 75M107 75L149 33M54 32V54M43 43H65M189 60V80M179 70H199" />
                        </g>
                        <g fill="currentColor">
                            <circle cx="65" cy="59" r="3"/><circle cx="213" cy="20" r="4"/><circle cx="31" cy="67" r="1.6"/>
                            <path d="M75 78Q76 85 82 86Q76 87 75 94Q74 87 68 86Q74 85 75 78M174 9Q176 19 184 20Q176 21 174 31Q172 21 164 20Q172 19 174 9"/>
                        </g>
                    </svg>
                </header>
                <ShopNotice />
                <ShopCatalog />
            </div>
        </main>
    );
}
