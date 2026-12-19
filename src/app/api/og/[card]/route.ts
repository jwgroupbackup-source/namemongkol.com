import { celebrityNameArticles, revisedCelebrityArticles } from '@/data/article-celebrity-names';
import { meaningDiscoverySeeds } from '@/data/meaningDiscovery';
import { premiumSearchTitle } from '@/data/premiumSearchSeo';
import { socialImageResponse } from '@/lib/socialImageResponse';

// A closed set of public images generated once per build. Never add arbitrary
// query strings or user-submitted names to the static route.
export const dynamic = 'force-static';
export const dynamicParams = false;

const cards = new Map<string, Record<string, string>>([
    ['default.png', { variant: 'default' }],
    ['home.png', { title: 'NameMongkol ศูนย์รวมเครื่องมือชื่อมงคล', subtitle: 'ค้นหาชื่อ วิเคราะห์ชื่อ ตั้งชื่อลูก และเปลี่ยนชื่อ' }],
    ['search.png', { title: 'ค้นหาชื่อมงคล', subtitle: 'ฐานข้อมูลอัปเดตต่อเนื่อง พร้อมความหมายและเลขศาสตร์', tag: 'Lucky Names' }],
    ['premium-search.png', { title: premiumSearchTitle, subtitle: 'คัดชื่อ แล้วตรวจร่วมกับนามสกุล', tag: 'Pro' }],
    ['meaning.png', { variant: 'article', title: 'ความหมายชื่อและข้อมูลคำอ่าน', subtitle: 'เริ่มจากความหมายที่ชอบ แล้วค่อยเลือกชื่อที่ใช้ได้จริง', tag: 'ความหมายชื่อ' }],
]);
for (const name of meaningDiscoverySeeds) {
    cards.set(`meaning-${name}.png`, {
        variant: 'article', title: `ความหมายชื่อ ${name} และข้อมูลคำอ่าน`,
        subtitle: 'ความหมาย คำอ่าน และที่มาของข้อมูล', tag: 'ความหมายชื่อ',
    });
}
for (const article of [...celebrityNameArticles, ...revisedCelebrityArticles]) {
    cards.set(`${article.slug}.png`, article.shareCard);
}

export function generateStaticParams() {
    return Array.from(cards.keys(), card => ({ card }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ card: string }> }) {
    const { card } = await params;
    const options = cards.get(card);
    if (!options) return new Response(null, { status: 404 });
    return socialImageResponse(new URLSearchParams(options));
}
