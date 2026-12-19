'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { shopProducts } from '@/data/shopProducts';
import { getHomePicks, nextPickStart, productCover } from '@/lib/shopCatalog';
import { ProductLink, ShopNotice } from './ProductLink';
import styles from './products.module.css';

const dwellMs = 6000;
type Slide = { direction: 1 | -1; columns: number; from: number; count: number };

function visibleCards(list: HTMLUListElement) {
    return Array.from(list.children).filter(card => card.clientWidth > 0).length;
}

function isDeparting(slide: Slide, index: number) {
    const column = index % slide.columns;
    return index < slide.count && (slide.direction === 1 ? column < 2 : column >= slide.columns - 2);
}

export function ShopPreview() {
    const list = useRef<HTMLUListElement>(null);
    const [start, setStart] = useState(0);
    const [slide, setSlide] = useState<Slide | null>(null);
    const [visible, setVisible] = useState(false);
    const [paused, setPaused] = useState(false);
    const [pointing, setPointing] = useState(false);
    const [focused, setFocused] = useState(false);

    useEffect(() => {
        const element = list.current;
        if (!element) return;
        const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
        const respectMotion = () => {
            if (motion.matches) {
                setPaused(true);
                setSlide(null);
            }
        };
        respectMotion();
        motion.addEventListener('change', respectMotion);
        let onScreen = false;
        const syncVisibility = () => setVisible(onScreen && !document.hidden);
        const observer = new IntersectionObserver(([entry]) => {
            onScreen = entry.intersectionRatio >= 0.15;
            syncVisibility();
        }, { threshold: 0.15 });
        observer.observe(element);
        document.addEventListener('visibilitychange', syncVisibility);
        return () => {
            observer.disconnect();
            motion.removeEventListener('change', respectMotion);
            document.removeEventListener('visibilitychange', syncVisibility);
        };
    }, []);

    const advance = useCallback((direction: 1 | -1) => {
        if (!list.current || slide) return;
        if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            const columns = Number(getComputedStyle(list.current).getPropertyValue('--columns'));
            setSlide({ direction, columns, from: start, count: visibleCards(list.current) });
        }
        setStart(nextPickStart(start, direction, shopProducts.length));
    }, [slide, start]);

    const running = visible && !paused && !pointing && !focused;
    useEffect(() => {
        if (slide) {
            // An interrupted CSS animation may never dispatch animationend.
            const fallback = window.setTimeout(() => setSlide(null), 1200);
            return () => window.clearTimeout(fallback);
        }
        if (!running || !list.current) return;
        // Warm only the two incoming images while the shelf is on screen.
        const count = visibleCards(list.current);
        for (let i = 0; i < 2; i++) {
            const image = new Image();
            image.src = productCover(shopProducts[(start + count + i) % shopProducts.length]);
        }
        const timer = window.setTimeout(() => advance(1), dwellMs);
        return () => window.clearTimeout(timer);
    }, [running, slide, start, advance]);

    const picks = getHomePicks(shopProducts, start);
    const previous = slide && getHomePicks(shopProducts, slide.from);
    const toggleLabel = paused ? 'เริ่มเลื่อนสินค้าอัตโนมัติ' : 'หยุดเลื่อนสินค้าอัตโนมัติ';
    return (
        <section
            className={styles.home}
            aria-labelledby="shop-preview-title"
            aria-roledescription="สไลด์สินค้า"
            onFocus={event => setFocused(event.target.matches('a, :focus-visible'))}
            onBlur={() => setFocused(false)}
        >
            <div className={styles.shelf}>
                <div className={`${styles.head} ${styles.shopHead}`}>
                    <h2 id="shop-preview-title">สินค้าสายมูแนะนำ</h2>
                    <p className={styles.shopHint}>แตะสินค้าเพื่อดูที่ Shopee</p>
                    <div className={styles.controls}>
                        <button type="button" aria-label="เลื่อนสินค้าก่อนหน้า" onClick={() => advance(-1)}>
                            <ChevronLeft aria-hidden="true" size={19} />
                        </button>
                        <button type="button" aria-label={toggleLabel} title={toggleLabel} onClick={() => {
                            setFocused(false);
                            setPaused(!paused);
                        }}>
                            {paused ? <Play aria-hidden="true" size={16} /> : <Pause aria-hidden="true" size={16} />}
                        </button>
                        <button type="button" aria-label="เลื่อนสินค้าถัดไป" onClick={() => advance(1)}>
                            <ChevronRight aria-hidden="true" size={19} />
                        </button>
                    </div>
                    <Link href="/shop" prefetch={false} data-track="funnel.shop.home.open">
                        ดูทั้งหมด {shopProducts.length} ชิ้น <ArrowRight aria-hidden="true" size={18} />
                    </Link>
                </div>
                <div
                    className={styles.window}
                    onPointerEnter={event => { if (event.pointerType === 'mouse') setPointing(true); }}
                    onPointerDown={() => setPointing(true)}
                    onPointerLeave={() => setPointing(false)}
                    onPointerCancel={() => setPointing(false)}
                >
                    <ul
                        ref={list}
                        className={styles.picks}
                        data-slide={slide?.direction}
                        aria-live={running ? 'off' : 'polite'}
                        onAnimationEnd={event => { if (event.target === event.currentTarget) setSlide(null); }}
                    >
                        {picks.map((product, i) => (
                            <li key={product.id}>
                                <ProductLink placement="home" product={product} />
                                {slide && previous && isDeparting(slide, i) && (
                                    <div className={styles.departing} inert aria-hidden="true">
                                        <ProductLink placement="home" product={previous[i]} />
                                    </div>
                                )}
                            </li>
                        ))}
                    </ul>
                </div>
                <ShopNotice />
            </div>
        </section>
    );
}
