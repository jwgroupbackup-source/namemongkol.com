import { Metadata } from 'next';
import ClientPage from './ClientPage';
import { fetchPremiumPublishedCount } from '@/lib/premiumNameDetails';
import { ogImageUrl, siteUrl } from '@/lib/seo';
import { namingBrandDescription, premiumCurationDescription, namingScienceNames, premiumSearchDescription } from '@/data/namingApproach';
import { NamingApproachSummary } from '@/components/NamingApproachSummary';
import { premiumSearchFaqItems, premiumSearchTitle } from '@/data/premiumSearchSeo';
import { PremiumSearchGuide } from './components/PremiumSearchGuide';
import { SoftYellowGlowBackground } from '@/components/ui/background-components';

const baseUrl = siteUrl.replace(/\/$/, '');
const socialImage = ogImageUrl({ title: premiumSearchTitle, subtitle: 'คัดชื่อ แล้วตรวจร่วมกับนามสกุล', tag: 'Pro' });
export const revalidate = 600;

export const metadata: Metadata = {
    title: { absolute: `${premiumSearchTitle} | NameMongkol` },
    description: premiumSearchDescription,
    keywords: ['เปลี่ยนชื่อมงคล', 'เปลี่ยนชื่อเสริมดวง', 'คัดชื่อเสริมดวง', 'ชื่อมงคลพรีเมียม', 'คัดเลือกชื่อมงคล Pro', 'วรรคเดช', 'วรรคศรี', 'ผลรวมเลขศาสตร์', 'อักษรนำ', 'ชื่อมงคลขั้นสูง', 'ตัวกรองชื่อ', 'ชื่อคัดพิเศษ'],

    openGraph: {
        title: premiumSearchTitle,
        description: premiumSearchDescription,
        url: `${baseUrl}/premium-search`,
        siteName: 'NameMongkol',
        locale: 'th_TH',
        type: 'website',
        images: [socialImage],
    },
    twitter: {
        card: 'summary_large_image',
        title: `${premiumSearchTitle} | NameMongkol`,
        description: premiumSearchDescription,
        images: [socialImage],
    },
    alternates: {
        canonical: `${baseUrl}/premium-search`,
    },
};

// Enhanced JSON-LD Schema for SEO
const createJsonLd = (count: number | null) => ({
    '@context': 'https://schema.org',
    '@graph': [
        {
            '@type': 'WebPage',
            '@id': `${baseUrl}/premium-search#webpage`,
            'url': `${baseUrl}/premium-search`,
            'name': `${premiumSearchTitle} | NameMongkol`,
            'description': premiumSearchDescription,
            'inLanguage': 'th-TH',
            'about': namingScienceNames.map(name => ({ '@type': 'Thing', name })),
            'isPartOf': { '@id': `${baseUrl}/#website` },
            'mainEntity': { '@id': `${baseUrl}/premium-search#software` },
        },
        {
            '@type': 'SoftwareApplication',
            '@id': `${baseUrl}/premium-search#software`,
            'name': 'NameMongkol Premium Search - เปลี่ยนชื่อมงคล Pro',
            'alternateName': 'คัดชื่อเสริมดวง Pro',
            'description': premiumSearchDescription,
            'applicationCategory': 'LifestyleApplication',
            'operatingSystem': 'Web',
            'url': `${baseUrl}/premium-search`,
            'featureList': [
                namingBrandDescription,
                premiumCurationDescription,
                count === null ? 'ฐานข้อมูลชื่อมงคลที่คัดสรรแล้ว' : `ฐานข้อมูลชื่อมงคล ${count.toLocaleString('th-TH')} ชื่อที่คัดสรรแล้ว`,
                'ระบบคัดกรองอักษรกาลกิณีตามวันเกิดที่เลือก',
                'เลือกอักษรนำตามทักษา (วรรคเดช/วรรคศรี)',
                'เลือกผลรวมเลขศาสตร์ที่สนใจ',
                'กรองตามวันเกิดและเพศ',
                'รายละเอียดชื่อจากข้อมูลต้นทางเมื่อมีข้อมูล'
            ]
        },
        {
            '@type': 'FAQPage',
            '@id': `${baseUrl}/premium-search#faq`,
            'mainEntity': premiumSearchFaqItems.map(faq => ({
                '@type': 'Question',
                'name': faq.question,
                'acceptedAnswer': { '@type': 'Answer', 'text': faq.answer },
            })),
        },
        {
            '@type': 'BreadcrumbList',
            '@id': `${baseUrl}/premium-search#breadcrumb`,
            'itemListElement': [
                {
                    '@type': 'ListItem',
                    'position': 1,
                    'name': 'หน้าแรก',
                    'item': baseUrl,
                },
                {
                    '@type': 'ListItem',
                    'position': 2,
                    'name': 'เปลี่ยนชื่อมงคล Pro',
                    'item': `${baseUrl}/premium-search`,
                },
            ],
        },
    ]
});

export default async function PremiumSearchPage() {
    const jsonLd = createJsonLd(await fetchPremiumPublishedCount());
    return (
        <>
            <script
                id="premium-search-json-ld"
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
            />
            <SoftYellowGlowBackground className="overflow-x-hidden font-sans text-[#5a5a82] selection:bg-amber-200 selection:text-[#172033]">
                <main className="relative z-10 mx-auto w-full max-w-7xl px-4 pb-24 pt-4 sm:px-6 md:pt-28">
                    <div className="space-y-4 md:space-y-10">
                        <ClientPage />
                        <PremiumSearchGuide />
                        <NamingApproachSummary premium />
                    </div>
                </main>
            </SoftYellowGlowBackground>
        </>
    );
}
