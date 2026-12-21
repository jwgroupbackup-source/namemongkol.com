'use client';

import { useState } from 'react';
import { ArrowDownUp, ChevronDown, LayoutGrid } from 'lucide-react';
import { shopCategories, shopProducts, type ShopCategory } from '@/data/shopProducts';
import { selectProducts, type ShopOrder } from '@/lib/shopCatalog';
import { ProductLink } from '@/components/shop/ProductLink';
import { GuideLink } from '@/components/shop/GuideLink';
import styles from './shop.module.css';

export default function ShopCatalog() {
    const [category, setCategory] = useState<ShopCategory | 'all'>('all');
    const [order, setOrder] = useState<ShopOrder>('curated');
    const products = selectProducts(shopProducts, category, order);

    return (
        <>
            <div className={styles.tools}>
                <label className={styles.control}>
                    <LayoutGrid aria-hidden="true" size={17} />
                    <select aria-label="หมวดสินค้า" value={category} onChange={event => setCategory(event.target.value as typeof category)}>
                        <option value="all">ทุกหมวด</option>
                        {Object.entries(shopCategories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                    <ChevronDown aria-hidden="true" size={16} />
                </label>
                <label className={styles.control}>
                    <ArrowDownUp aria-hidden="true" size={17} />
                    <select aria-label="เรียงสินค้า" value={order} onChange={event => setOrder(event.target.value as ShopOrder)}>
                        <option value="curated">ลำดับแนะนำ</option>
                        <option value="low">ราคาต่ำไปสูง</option>
                        <option value="high">ราคาสูงไปต่ำ</option>
                    </select>
                    <ChevronDown aria-hidden="true" size={16} />
                </label>
                <p className={styles.count} role="status" aria-atomic="true">
                    {category === 'all' ? 'ทั้งหมด' : shopCategories[category]} {products.length} ชิ้น
                </p>
                {(category !== 'all' || order !== 'curated') && (
                    <button type="button" onClick={() => { setOrder('curated'); setCategory('all'); }}>ล้างตัวกรอง</button>
                )}
            </div>
            {category !== 'all' && <div className={styles.filteredGuide}><GuideLink category={category} /></div>}
            <ul className={styles.list} aria-label="รายการสินค้า">
                {products.map((product, index) => (
                    <li key={product.id}><ProductLink placement="catalog" product={product} eager={index < 2} /></li>
                ))}
            </ul>
        </>
    );
}
