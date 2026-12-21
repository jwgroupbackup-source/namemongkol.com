import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, ChevronDown, ChevronRight } from 'lucide-react';
import { ProductLink, ShopNotice } from '@/components/shop/ProductLink';
import { shopGuideLinks } from '@/data/shopGuideLinks';
import type { ShopCategory } from '@/data/shopProducts';
import { shopGuides } from '@/data/shopGuides';
import { canonicalUrl } from '@/lib/seo';
import { productCover } from '@/lib/shopCatalog';
import shop from '../shop.module.css';
import styles from './guide.module.css';

type Props = { params: Promise<{ slug: string }> };

const topics = {
    birthday: { heading: 'เทียบกำไลตามวันเกิด', related: ['aura', 'wallets'] },
    numbers: { heading: 'เทียบวัสดุและราคาแหวน', related: ['engraving', 'sim'] },
    wallets: { heading: 'เทียบทรงและสีของกระเป๋า', related: ['birthday', 'deities'] },
    sim: { heading: 'เทียบกลุ่มเบอร์ AIS', related: ['numbers', 'engraving'] },
    aura: { heading: 'เทียบสีและการร้อยหิน', related: ['birthday', 'deities'] },
    engraving: { heading: 'ตัวอย่างสร้อยสลักชื่อ', related: ['numbers', 'birthday'] },
    deities: { heading: 'เทียบจี้กับแผ่นพก', related: ['wallets', 'horses'] },
    horses: { heading: 'เทียบโปสเตอร์กับแคนวาส', related: ['deities', 'aura'] },
} satisfies Record<ShopCategory, { heading: string; related: ShopCategory[] }>;

export const dynamicParams = false;

export function generateStaticParams() {
    return shopGuides.map(({ slug }) => ({ slug }));
}

function getGuide(slug: string) {
    const guide = shopGuides.find(item => item.slug === slug);
    if (!guide) notFound();
    return guide;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { title, description, slug, comparisons } = getGuide((await params).slug);
    const url = canonicalUrl(`/shop/${slug}`);
    const cover = comparisons[0].product;
    const images = [{ url: canonicalUrl(productCover(cover)), alt: `${cover.title} ${cover.detail}` }];
    return {
        title, description,
        alternates: { canonical: url },
        openGraph: { type: 'article', title, description, url, images, locale: 'th_TH', siteName: 'NameMongkol' },
        twitter: { card: 'summary', title, description, images },
    };
}

export default async function ShopGuidePage({ params }: Props) {
    const { slug, title, label, intro, description, comparisons, sections, questions, tool } = getGuide((await params).slug);
    const url = canonicalUrl(`/shop/${slug}`);
    const cover = comparisons[0].product;
    const topic = topics[cover.category];
    const schema = {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'Article',
                headline: title,
                description,
                inLanguage: 'th-TH',
                mainEntityOfPage: url,
                author: { '@id': canonicalUrl('/#organization'), '@type': 'Organization', name: 'NameMongkol' },
                image: comparisons.map(({ product }) => canonicalUrl(productCover(product))),
            },
            {
                '@type': 'BreadcrumbList',
                itemListElement: [
                    { '@type': 'ListItem', position: 1, name: 'หน้าหลัก', item: canonicalUrl('/') },
                    { '@type': 'ListItem', position: 2, name: 'สินค้าสายมู', item: canonicalUrl('/shop') },
                    { '@type': 'ListItem', position: 3, name: label, item: url },
                ],
            },
        ],
    };

    return (
        <main className={shop.page}>
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, '\\u003c') }} />
            <article className={styles.guide}>
                <nav aria-label="เส้นทางนำทาง" className={styles.crumbs}>
                    <Link href="/" prefetch={false}>หน้าหลัก</Link>
                    <ChevronRight size={14} aria-hidden="true" />
                    <Link href="/shop" prefetch={false}>สินค้าสายมู</Link>
                    <ChevronRight size={14} aria-hidden="true" />
                    <span aria-current="page">{label}</span>
                </nav>
                <header className={styles.lead}>
                    <div>
                        <h1>{title}</h1>
                        <p>{intro}</p>
                        <Link href={tool.href} prefetch={false} className={styles.tool} data-track={`funnel.shop.guide_${cover.category}.tool`}>
                            {tool.label} <ArrowRight size={18} aria-hidden="true" />
                        </Link>
                    </div>
                    <Image src={productCover(cover)} width={248} height={248} alt={`${cover.title} ${cover.detail}`}
                        className={styles.photo} unoptimized loading="eager" />
                </header>

                <section aria-labelledby="compare-title" className={styles.compare}>
                    <h2 id="compare-title">{topic.heading}</h2>
                    <ShopNotice />
                    <table aria-labelledby="compare-title">
                        <thead>
                            <tr><th scope="col">สินค้าและราคา</th><th scope="col">เหมาะกับใคร</th><th scope="col">เช็กกับร้านก่อนซื้อ</th></tr>
                        </thead>
                        <tbody>
                            {comparisons.map(({ product, bestFor, check }, index) => (
                                <tr key={product.id}>
                                    <th scope="row"><ProductLink product={product} placement="guide" eager={index === 0} /></th>
                                    <td><b aria-hidden="true">เหมาะกับ</b>{bestFor}</td>
                                    <td><b aria-hidden="true">เช็กก่อนซื้อ</b>{check}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </section>

                <div className={styles.reading}>
                    <nav aria-label="สารบัญคู่มือ" className={styles.contents}>
                        <strong>ในคู่มือนี้</strong>
                        {sections.map(({ heading }, index) => <a key={heading} href={`#part-${index + 1}`}>{heading}</a>)}
                        <a href="#questions">คำถามที่พบบ่อย</a>
                    </nav>
                    <div>
                        {sections.map(({ heading, body, rows }, index) => (
                            <section key={heading} id={`part-${index + 1}`}>
                                <h2>{heading}</h2>
                                <p>{body}</p>
                                {rows && (
                                    <dl>
                                        {rows.map(([term, detail]) => (
                                            <div key={term}><dt>{term}</dt><dd>{detail}</dd></div>
                                        ))}
                                    </dl>
                                )}
                            </section>
                        ))}
                        <section id="questions">
                            <h2>คำถามที่พบบ่อย</h2>
                            {questions.map(({ question, answer }) => (
                                <details key={question}>
                                    <summary>{question}<ChevronDown size={20} aria-hidden="true" /></summary>
                                    <p>{answer}</p>
                                </details>
                            ))}
                        </section>
                        <nav className={styles.more} aria-label="คู่มือที่เกี่ยวข้อง">
                            <h2>คู่มือที่เกี่ยวข้อง</h2>
                            {topic.related.map(category => (
                                <Link key={category} href={`/shop/${shopGuideLinks[category].slug}`} prefetch={false}
                                    data-track={`funnel.shop.guide_${category}.open`}>
                                    วิธีเลือก{shopGuideLinks[category].label} <ArrowRight size={18} aria-hidden="true" />
                                </Link>
                            ))}
                            <Link href="/shop#guides" prefetch={false}>ดูคู่มือเลือกซื้อทุกหมวด</Link>
                        </nav>
                    </div>
                </div>
            </article>
        </main>
    );
}
