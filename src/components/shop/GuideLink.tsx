import Link from 'next/link';
import { BookOpen } from 'lucide-react';
import { shopGuideLinks } from '@/data/shopGuideLinks';
import type { ShopCategory } from '@/data/shopProducts';
import styles from './products.module.css';

export function GuideLink({ category }: { category: ShopCategory }) {
    const guide = shopGuideLinks[category];
    return (
        <Link href={`/shop/${guide.slug}`} prefetch={false} className={styles.guideLink}
            data-track={`funnel.shop.guide_${category}.open`}>
            <BookOpen size={17} aria-hidden="true" />
            วิธีเลือก{guide.label}
        </Link>
    );
}
