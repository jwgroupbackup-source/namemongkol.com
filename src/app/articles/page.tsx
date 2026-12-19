import React from 'react';
import Link from 'next/link';
import { articleFaqs } from './topicClusters';
import { getPublishedArticles, articleTimestamp as parseThaiDate } from '@/lib/publishedArticles';
import { Calendar, ArrowLeft, Search } from 'lucide-react';
import type { Metadata } from 'next';
import type { Article } from '@/data/articles';
import { ArticleImage } from '@/components/ArticleImage';
import { ArticleViewCounter, ArticleViewStatsProvider } from '@/components/ArticleViewStats';
import { SoftYellowGlowBackground } from '@/components/ui/background-components';
import { siteUrl } from '@/lib/seo';
import { isRedirectedArticleSlug } from '@/lib/articleRedirects';
import { topicClusters } from './topicClusters';

export const revalidate = 86400;

function getArticleCoverAlt(article: Article) {
    return article.coverImageAlt?.trim() || `ภาพปกบทความ ${article.title}`;
}

// Base URL for metadata
const baseUrl = siteUrl;

const hubMetadata: Metadata = {
    metadataBase: new URL(baseUrl),
    title: { absolute: 'บทความชื่อมงคล ตั้งชื่อลูกตามวันเกิด เลขศาสตร์และทักษา | NameMongkol' },
    description: 'รวมบทความศาสตร์ตั้งชื่อมงคล ครบทุกเรื่อง: วิธีตั้งชื่อลูกชายหญิง เลขศาสตร์ผลรวมมงคล ทักษาปกรณ์ อายตนะ 6 และอักษรกาลกิณี',
    keywords: 'บทความชื่อมงคล, ตั้งชื่อลูก, หลักการตั้งชื่อ, เลขศาสตร์ชื่อ, ทักษาปกรณ์, อายตนะ 6, ผลรวมมงคล, อักษรกาลกิณี, เปลี่ยนชื่อเสริมดวง, ชื่อลูกชายมงคล, ชื่อลูกสาวมงคล, ความหมายชื่อ',

    alternates: { canonical: `${baseUrl.replace(/\/$/, '')}/articles` },

    // Robots directives for AI crawlers & snippet optimization
    robots: {
        index: true,
        follow: true,
        googleBot: {
            index: true,
            follow: true,
            'max-snippet': -1,
            'max-image-preview': 'large',
            'max-video-preview': -1,
        },
    },

    openGraph: {
        title: 'บทความชื่อมงคล - คู่มือตั้งชื่อลูก เลขศาสตร์ ทักษา | NameMongkol',
        description: 'รวมบทความศาสตร์ตั้งชื่อมงคลครบทุกเรื่อง วิธีตั้งชื่อลูก เลขศาสตร์ ทักษาปกรณ์ อายตนะ 6 พร้อมตัวอย่างชื่อมงคล',
        url: `${baseUrl}/articles`,
        siteName: 'NameMongkol',
        locale: 'th_TH',
        type: 'website',
        images: [
            {
                url: `${baseUrl}/api/og?variant=default&title=บทความชื่อมงคล&subtitle=รวมความรู้ศาสตร์การตั้งชื่อ%20เลขศาสตร์%20ทักษา%20อายตนะ&tag=Articles`,
                width: 1200,
                height: 630,
                alt: 'บทความชื่อมงคล – NameMongkol คลังความรู้การตั้งชื่อ เลขศาสตร์ ทักษาปกรณ์',
            },
        ],
    },
    twitter: {
        card: 'summary_large_image',
        title: 'บทความชื่อมงคล - คู่มือตั้งชื่อลูก เลขศาสตร์ ทักษา | NameMongkol',
        description: 'รวมบทความศาสตร์ตั้งชื่อมงคล วิธีตั้งชื่อลูก เลขศาสตร์ ทักษาปกรณ์ อายตนะ 6',
        images: [
            {
                url: `${baseUrl}/api/og?variant=default&title=บทความชื่อมงคล`,
                alt: 'บทความชื่อมงคล – NameMongkol',
            },
        ],
    },
};

type ArticlesPageProps = {
    searchParams?: Promise<{
        q?: string | string[];
        category?: string | string[];
    }>;
};

function firstParam(value?: string | string[]) {
    return ((Array.isArray(value) ? value[0] : value) ?? '').trim();
}

export async function generateMetadata({ searchParams }: ArticlesPageProps): Promise<Metadata> {
    const params = await searchParams;
    if (!firstParam(params?.q) && !firstParam(params?.category)) return hubMetadata;
    return { ...hubMetadata, robots: { index: false, follow: true } };
}

export default async function ArticlesPage({ searchParams }: ArticlesPageProps) {
    const articles = (await getPublishedArticles()).filter(article => !isRedirectedArticleSlug(article.slug));
    const params = await searchParams;
    const query = firstParam(params?.q);
    const activeCategory = firstParam(params?.category);
    const isFiltered = Boolean(query || activeCategory);
    const normalizedQuery = query.toLowerCase();
    const categories = Array.from(new Set(articles.map(article => article.category).filter(Boolean)))
        .sort((a, b) => a.localeCompare(b, 'th'));
    const filteredArticles = articles.filter((article) => {
        const matchesCategory = !activeCategory || article.category === activeCategory;
        const searchableText = `${article.title} ${article.excerpt} ${article.category} ${article.keywords.join(' ')}`.toLowerCase();
        const matchesQuery = !normalizedQuery || searchableText.includes(normalizedQuery);
        return matchesCategory && matchesQuery;
    });
    const visibleArticles = isFiltered ? filteredArticles : articles;
    const lastModified = Math.max(0, ...articles.map(article => parseThaiDate(article.dateModified || article.date)));

    // Organization Schema (EEAT signal – author/publisher identity)
    const organizationJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        '@id': `${baseUrl}/#organization`,
        'name': 'NameMongkol',
        'url': baseUrl,
        'logo': {
            '@type': 'ImageObject',
            'url': `${baseUrl}/logo.png`,
            'width': 200,
            'height': 60,
        },
        'sameAs': [
            'https://www.facebook.com/namemongkol',
        ],
        'description': 'คลังบทความและเครื่องมือวิเคราะห์ชื่อมงคล ตั้งชื่อลูก และเปลี่ยนชื่อ โดยอธิบายหลักที่ใช้และข้อจำกัดของผลลัพธ์อย่างโปร่งใส',
    };

    // WebSite Schema (enables Google Sitelinks Searchbox)
    const websiteJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        '@id': `${baseUrl}/#website`,
        'url': baseUrl,
        'name': 'NameMongkol',
        'publisher': { '@id': `${baseUrl}/#organization` },
        'inLanguage': 'th-TH',
        'potentialAction': {
            '@type': 'SearchAction',
            'target': `${baseUrl}/articles?q={search_term_string}`,
            'query-input': 'required name=search_term_string',
        },
    };

    // WebPage Schema with speakable – helps AI assistants (ChatGPT, Perplexity, Gemini) read this page
    const webpageJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        '@id': `${baseUrl}/articles#webpage`,
        'url': `${baseUrl}/articles`,
        'name': 'บทความชื่อมงคล - คู่มือตั้งชื่อลูก เลขศาสตร์ ทักษา อายตนะ 6',
        'description': 'รวมบทความศาสตร์ตั้งชื่อมงคลครบทุกเรื่อง: วิธีตั้งชื่อลูกชายหญิง เลขศาสตร์ผลรวมมงคล ทักษาปกรณ์ อายตนะ 6 และอักษรกาลกิณี',
        'isPartOf': { '@id': `${baseUrl}/#website` },
        'publisher': { '@id': `${baseUrl}/#organization` },
        'inLanguage': 'th-TH',
        ...(lastModified && { dateModified: new Date(lastModified).toISOString() }),
        // speakable: tells AI assistants which CSS selectors contain the most important content
        'speakable': {
            '@type': 'SpeakableSpecification',
            'cssSelector': ['h1', '.articles-intro', '.faq-section'],
        },
        'breadcrumb': {
            '@type': 'BreadcrumbList',
            'itemListElement': [
                { '@type': 'ListItem', 'position': 1, 'name': 'หน้าหลัก', 'item': baseUrl },
                { '@type': 'ListItem', 'position': 2, 'name': 'บทความชื่อมงคล', 'item': `${baseUrl}/articles` },
            ],
        },
        'mainEntity': {
            '@type': 'ItemList',
            'name': 'รายการบทความชื่อมงคล',
            'numberOfItems': visibleArticles.length,
            'itemListElement': visibleArticles.slice(0, 15).map((article, index) => ({
                '@type': 'ListItem',
                'position': index + 1,
                'item': {
                    '@type': 'Article',
                    '@id': `${baseUrl}/articles/${article.slug}`,
                    'headline': article.title,
                    'description': article.excerpt,
                    'url': `${baseUrl}/articles/${article.slug}`,
                    'datePublished': new Date(parseThaiDate(article.date)).toISOString(),
                    'dateModified': new Date(parseThaiDate(article.dateModified || article.date)).toISOString(),
                    'inLanguage': 'th-TH',
                    ...(article.coverImage && {
                        'image': {
                            '@type': 'ImageObject',
                            'url': /^https?:\/\//i.test(article.coverImage) ? article.coverImage : `${baseUrl}${article.coverImage}`,
                        },
                    }),
                    'author': {
                        '@type': 'Organization',
                        '@id': `${baseUrl}/#organization`,
                        'name': article.author || 'NameMongkol',
                    },
                    'publisher': {
                        '@type': 'Organization',
                        '@id': `${baseUrl}/#organization`,
                        'name': 'NameMongkol',
                        'logo': {
                            '@type': 'ImageObject',
                            'url': `${baseUrl}/logo.png`,
                        },
                    },
                    'isPartOf': { '@id': `${baseUrl}/articles#webpage` },
                },
            })),
        },
    };

    // FAQ Schema for common questions (AEO – answer engine ready)
    const faqJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        '@id': `${baseUrl}/articles#faq`,
        mainEntity: articleFaqs.map(({ question, answer }) => ({
            '@type': 'Question',
            name: question,
            acceptedAnswer: { '@type': 'Answer', text: answer },
        })),
    };

    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{
                    __html: JSON.stringify([organizationJsonLd, websiteJsonLd, webpageJsonLd, faqJsonLd]).replace(/</g, '\\u003c'),
                }}
            />
            <SoftYellowGlowBackground className="font-sans overflow-x-hidden pb-28">
                <main className="w-full max-w-[1400px] mx-auto px-3 sm:px-4 pb-8 relative z-10 pt-6 md:pt-24">
                    {/* Breadcrumb */}
                    <nav className="hidden sm:block max-w-4xl mx-auto mb-6 text-sm" style={{ color: '#8e8eaa' }} aria-label="Breadcrumb">
                        <ol className="flex items-center gap-2">
                            <li><Link prefetch={false} href="/" className="hover:text-[#1a1a3e] transition-colors">หน้าหลัก</Link></li>
                            <li style={{ color: '#ddddf0' }}>/</li>
                            <li className="font-medium" style={{ color: '#c9933a' }}>บทความชื่อมงคล</li>
                        </ol>
                    </nav>

                    {/* Header */}
                    <div className="max-w-4xl mx-auto mb-8 sm:mb-12">
                        <Link prefetch={false} href="/" className="inline-flex items-center gap-2 mb-4 sm:mb-6 transition-colors text-sm sm:text-base" style={{ color: '#8e8eaa' }}>
                            <ArrowLeft size={16} />
                            กลับหน้าหลัก
                        </Link>

                        <h1 className="text-2xl sm:text-3xl md:text-5xl font-bold mb-3 sm:mb-4" style={{ color: '#1a1a3e' }}>
                            บทความชื่อมงคล
                        </h1>
                        <p className="articles-intro text-sm sm:text-lg leading-relaxed text-[#5a5a82]">
                            ค้นจาก {articles.length} บทความใน {categories.length} หมวด ตั้งแต่ชื่อลูกตามวันเกิด ไปจนถึงวิธีอ่านผังทักษาและคู่เลขในเบอร์มือถือ
                        </p>
                        <form role="search" aria-label="ค้นหาบทความ" action="/articles" method="GET"
                            className="mt-5 grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(10rem,14rem)_auto]">
                            <input
                                type="search" name="q" defaultValue={query}
                                placeholder="ลองค้นหา ชื่อลูกชายวันอาทิตย์ หรือ ทักษา"
                                aria-label="คำค้นบทความ"
                                className="col-span-2 sm:col-span-1 min-w-0 rounded-xl border border-[#c9c9dd] bg-white px-4 py-3 text-base text-[#1a1a3e] placeholder:text-slate-500 focus:outline-2 focus:outline-amber-600"
                            />
                            <select name="category" defaultValue={activeCategory} aria-label="หมวดหมู่บทความ"
                                className="min-w-0 rounded-xl border border-[#c9c9dd] bg-white px-3 py-3 text-base text-[#1a1a3e] focus:outline-2 focus:outline-amber-600">
                                <option value="">ทุกหมวดหมู่</option>
                                {categories.map(category => <option key={category} value={category}>{category}</option>)}
                            </select>
                            <button type="submit" className="flex items-center justify-center gap-2 rounded-xl bg-[#1a1a3e] px-5 py-3 font-semibold text-white hover:bg-[#343466]">
                                <Search size={18} aria-hidden="true" /> ค้นหา
                            </button>
                        </form>
                        {isFiltered && (
                            <div className="mt-4 flex items-center justify-between gap-3 text-sm text-slate-700">
                                <p role="status">พบ {visibleArticles.length} จาก {articles.length} บทความ</p>
                                <Link href="/articles" prefetch={false} className="font-medium text-amber-800 underline underline-offset-4">ล้างตัวกรอง</Link>
                            </div>
                        )}
                    </div>

                    {!isFiltered && (
                        <section className="mx-auto mb-9 max-w-[1400px]" aria-labelledby="topic-clusters-heading">
                            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                                <h2 id="topic-clusters-heading" className="text-xl font-bold text-[#1a1a3e] sm:text-2xl">เลือกอ่านตามเรื่องที่สนใจ</h2>
                                <a href="#article-list" className="text-sm font-medium text-amber-800 hover:underline">ไปที่บทความทั้งหมด ↓</a>
                            </div>
                            <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-4">
                                {topicClusters.map(cluster => (
                                    <details key={cluster.title} className="group rounded-xl border border-[#ddddf0] bg-white open:border-amber-500">
                                        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-4 py-3.5 font-semibold text-[#1a1a3e] hover:bg-amber-50">
                                            {cluster.title}
                                            <span aria-hidden="true" className="text-xl leading-none text-amber-700 transition-transform group-open:rotate-45">+</span>
                                        </summary>
                                        <p className="px-4 pb-2 text-sm leading-relaxed text-[#5a5a82]">{cluster.description}</p>
                                        <ul className="divide-y divide-slate-100 px-4 pb-2">
                                            {cluster.links.map(link => (
                                                <li key={link.href}>
                                                    <Link prefetch={false} href={link.href} className="block py-3 text-sm font-medium text-amber-800 hover:underline">
                                                        {link.label}
                                                    </Link>
                                                </li>
                                            ))}
                                        </ul>
                                    </details>
                                ))}
                            </div>
                        </section>
                    )}
                    <h2 id="article-list" className="mb-4 scroll-mt-24 text-xl font-bold text-[#1a1a3e] sm:text-2xl">
                        {isFiltered ? 'ผลการค้นหา' : 'บทความทั้งหมด'}
                    </h2>
                    <ArticleViewStatsProvider slugs={visibleArticles.map((article) => article.slug)}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 max-w-[1400px] mx-auto">
                        {visibleArticles.map((article, index) => (
                            <Link prefetch={false}
                                key={article.slug}
                                href={`/articles/${article.slug}`}
                                className="group rounded-2xl overflow-hidden transition-all duration-300 hover:-translate-y-1.5 bg-[#0f172a] border border-[#1e293b] shadow-lg hover:border-amber-500/30 hover:shadow-[0_8px_30px_rgba(245,158,11,0.12)]"
                            >
                                <article
                                    className="flex flex-col h-full"
                                    itemScope
                                    itemType="https://schema.org/Article"
                                >
                                    {/* Cover image */}
                                    <div className="aspect-[16/10] w-full relative overflow-hidden bg-[#0c0e13]">
                                        {/* Hover amber shimmer at top edge */}
                                        <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-amber-400/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 z-20" />
                                        <div className="absolute inset-0 p-2">
                                            <ArticleImage
                                                src={article.coverImage as string}
                                                alt={getArticleCoverAlt(article)}
                                                priority={index < 4}
                                                objectFit="contain"
                                                variant="card"
                                                className="scale-100"
                                            />
                                        </div>
                                        {/* Category badge */}
                                        <div className="absolute top-2.5 right-2.5 max-w-[calc(100%-1rem)] truncate px-2.5 py-1 rounded-full text-[9px] sm:text-[10px] font-semibold z-10 tracking-wide bg-black/60 backdrop-blur-md border border-white/10 text-white shadow-lg">
                                            {article.category}
                                        </div>
                                        <ArticleViewCounter slug={article.slug} className="absolute bottom-2.5 left-2.5 z-10" />
                                    </div>

                                    {/* Card body */}
                                    <div className="p-4 flex flex-col flex-grow relative bg-[#0f172a]">
                                        {/* Date row */}
                                        <div className="flex items-center gap-1.5 mb-3 text-slate-400">
                                            <Calendar size={11} className="shrink-0" />
                                            <time
                                                dateTime={new Date(parseThaiDate(article.date)).toISOString()}
                                                itemProp="datePublished"
                                                className="text-[11px] truncate"
                                            >
                                                {new Date(parseThaiDate(article.date)).toLocaleDateString('th-TH', { year: 'numeric', month: 'short', day: 'numeric' })}
                                            </time>
                                        </div>

                                        {/* Title */}
                                        <h3
                                            className="text-sm font-bold mb-2 leading-snug line-clamp-3 sm:line-clamp-2 transition-colors duration-200 text-slate-100"
                                            itemProp="headline"
                                        >
                                            <span className="group-hover:text-amber-400 transition-colors duration-200">{article.title}</span>
                                        </h3>

                                        {/* Excerpt */}
                                        <p
                                            className="text-xs leading-relaxed mb-4 line-clamp-2 text-slate-300"
                                            itemProp="description"
                                        >
                                            {article.excerpt}
                                        </p>
                                        <meta itemProp="url" content={`${baseUrl}/articles/${article.slug}`} />
                                        <meta itemProp="author" content={article.author || 'NameMongkol'} />

                                        {/* Footer row */}
                                        <div className="flex mt-auto pt-3 items-center justify-between gap-3 border-t border-slate-700/50">
                                            <span className="text-xs font-semibold tracking-wide transition-colors duration-200 text-amber-400 group-hover:text-amber-300">
                                                อ่านเพิ่มเติม →
                                            </span>
                                            <span className="text-[10px] text-slate-500 truncate" itemProp="author">{article.author}</span>
                                        </div>
                                    </div>
                                </article>
                            </Link>
                        ))}
                    </div>
                    </ArticleViewStatsProvider>

                    {visibleArticles.length === 0 && (
                        <div className="mx-auto max-w-xl rounded-2xl px-6 py-12 text-center border" style={{ background: '#ffffff', borderColor: '#ddddf0', color: '#8e8eaa' }}>
                            <p className="text-base" style={{ color: '#1a1a3e' }}>ยังไม่พบบทความที่ตรงกับตัวกรองนี้</p>
                            <Link prefetch={false} href="/articles" className="mt-4 inline-flex rounded-full border px-4 py-2 text-sm font-medium transition" style={{ borderColor: 'rgba(201,147,58,0.35)', background: 'rgba(201,147,58,0.08)', color: '#c9933a' }}>
                                ดูบทความทั้งหมด
                            </Link>
                        </div>
                    )}

                    {/* SEO Content Section - FAQ (speakable target for AI assistants) */}
                    <section className="faq-section max-w-4xl mx-auto mt-16 pt-12" style={{ borderTop: '1px solid #ddddf0' }} aria-labelledby="faq-heading">
                        <h2 id="faq-heading" className="text-2xl font-bold mb-8 flex items-center gap-3" style={{ color: '#1a1a3e' }}>
                            <span className="text-3xl">❓</span>
                            คำถามที่พบบ่อยเกี่ยวกับการตั้งชื่อมงคล
                        </h2>

                        <div className="space-y-4">
                            {articleFaqs.map(({ question, answer, href, label }) => (
                                <details key={question} className="group rounded-xl border border-[#ddddf0] bg-white">
                                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 font-medium text-[#1a1a3e] hover:bg-[#f8f8fc]">
                                        {question}
                                        <span aria-hidden="true" className="text-xl text-amber-700 transition-transform group-open:rotate-45">+</span>
                                    </summary>
                                    <div className="px-5 pb-5 leading-relaxed text-[#5a5a82]">
                                        <p>{answer}</p>
                                        <Link prefetch={false} href={href} className="mt-3 inline-block font-medium text-amber-800 underline underline-offset-4">{label}</Link>
                                    </div>
                                </details>
                            ))}
                        </div>
                    </section>

                    {/* CTA Section */}
                    <section className="max-w-4xl mx-auto mt-16 rounded-2xl p-8 text-center border" style={{ background: 'linear-gradient(135deg, #fffbeb 0%, #ffffff 50%, #eeebf8 100%)', borderColor: '#ddddf0', boxShadow: '0 4px 24px rgba(201,147,58,0.10)' }}>
                        <h2 className="text-2xl md:text-3xl font-bold mb-4" style={{ color: '#1a1a3e' }}>
                            อยากรู้ว่าชื่อของคุณเป็นมงคลไหม?
                        </h2>
                        <p className="mb-6 max-w-2xl mx-auto" style={{ color: '#5a5a82' }}>
                            ลองกรอกชื่อและนามสกุลเพื่อดูผลรวมเลขศาสตร์ ทักษา และอักษรกาลกิณีตามวันเกิด
                        </p>
                        <div className="flex flex-col sm:flex-row gap-4 justify-center">
                            <Link prefetch={false} href="/name-check" className="wtp-button-primary inline-flex items-center justify-center gap-2 py-4 px-8 rounded-full transition-all hover:scale-105">
                                <span>วิเคราะห์ชื่อมงคลฟรี</span>
                                <ArrowLeft size={18} className="rotate-180" />
                            </Link>
                            <Link prefetch={false} href="/premium-search" className="inline-flex items-center justify-center gap-2 font-bold py-4 px-8 rounded-full transition-all border" style={{ background: '#ffffff', borderColor: '#ddddf0', color: '#1a1a3e' }}>
                                <span>👑 ค้นหาชื่อมงคล Premium</span>
                            </Link>
                        </div>
                    </section>
                </main>
            </SoftYellowGlowBackground>
        </>
    );
}
