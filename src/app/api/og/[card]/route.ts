import { celebrityNameArticles, revisedCelebrityArticles } from '@/data/article-celebrity-names';
import { meaningDiscoverySeeds } from '@/data/meaningDiscovery';
import { premiumSearchTitle } from '@/data/premiumSearchSeo';
import { DAY_META, ZODIAC_META, dayWallpaperHeading } from '@/data/wallpaperPageMetadata';
import { REVIEWED_DAY_WALLPAPERS } from '@/data/wallpaperDayContent';
import { getPublishedNicknameCollections } from '@/lib/nicknameCollections';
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
    ['names.png', { title: 'ตั้งชื่อลูกพร้อมความหมาย', subtitle: 'เลือกชื่อลูกชาย ลูกสาว และไอเดียชื่อเล่น', tag: 'Baby Names' }],
    ['nicknames.png', { title: 'ชื่อเล่นมงคล', subtitle: 'เลือกจากความหมาย วันเกิด และเลขศาสตร์' }],
    ['name-check.png', { title: 'วิเคราะห์ชื่อ-นามสกุลฟรี', subtitle: 'ถอดอักษรเป็นเลขศาสตร์ เช็กคู่เลขในชื่อ', tag: 'Name Analysis' }],
    ['name-generator.png', { title: 'สร้างชื่อมงคลด้วย AI Grade A+', subtitle: 'ตั้งชื่อลูก เปลี่ยนชื่อ และชื่อแบรนด์ พร้อมเลขศาสตร์', tag: 'AI Name Generator' }],
    ['name-analysis.png', { title: 'เช็คชื่อมงคล วิเคราะห์หลายชื่อ', subtitle: 'ตรวจเลขศาสตร์ ทักษา กาลกิณี จัดเกรด A+', tag: 'Bulk Analysis' }],
    ['compare-names.png', { title: 'เปรียบเทียบชื่อมงคลฟรี', subtitle: 'เห็นผลข้างกัน เลือกชื่อที่ใช่', tag: 'Name Comparison' }],
    ['premium-analysis.png', { title: 'วิเคราะห์ชื่อมงคลขั้นสูง', subtitle: 'คัดจากฐานพรีเมียม ตามวันเกิดและนามสกุล', tag: 'Premium Analysis' }],
    ['phone-analysis.png', { variant: 'phone' }],
    ['aura-analysis.png', { title: 'วิเคราะห์ออร่าและตัวตนผ่านชื่อ ด้วย AI', subtitle: 'ค้นพบบุคลิกภาพ สีมงคล และอาชีพที่เหมาะกับตัวตนของคุณ', tag: 'Name Aura' }],
    ['palm-analysis.png', { title: 'วิเคราะห์ลายมือออนไลน์ด้วย AI ดู 4 เส้นหลักฟรี', subtitle: 'ดูเส้นชีวิต เส้นสมอง เส้นหัวใจ และเส้นวาสนาจากภาพฝ่ามือ', tag: 'Palm Analysis' }],
    ['articles.png', { title: 'บทความชื่อมงคล', subtitle: 'รวมความรู้ศาสตร์การตั้งชื่อ เลขศาสตร์ ทักษา อายตนะ', tag: 'Articles' }],
    ['celebrity-names.png', { variant: 'celebrity', title: 'ถอดรหัสชื่อคนดัง', subtitle: 'เข้าใจเกรด A+ เฉพาะชื่อ ผ่านวิธีคำนวณและแหล่งข้อมูลที่ตรวจสอบได้', tag: 'กรณีศึกษาเพื่อการเรียนรู้' }],
    ['wallpapers.png', { title: 'วอลเปเปอร์มงคลตามวันเกิดและราศี', subtitle: 'เลือกวันเกิด ราศี หรือเป้าหมาย · ดูภาพและเงื่อนไขก่อนดาวน์โหลด', tag: 'Wallpapers' }],
    ['wallpapers-finance.png', { title: 'วอลเปเปอร์เสริมดวงการเงิน', subtitle: 'คอลเลกชันมรกตและทอง 4289 · 4 ภาพ · ดาวน์โหลด 15 เครดิต', tag: 'Wallpapers' }],
    ['wallpapers-zodiac.png', { title: 'วอลเปเปอร์ตามราศี', subtitle: 'เสริมดวงครบ 12 ราศี', tag: 'Wallpapers' }],
    ['wallpapers-custom.png', { title: 'สร้างวอลเปเปอร์มงคล', subtitle: 'ออกแบบส่วนตัวด้วย AI', tag: 'Custom Wallpaper' }],
    ['reviews.png', { title: 'รีวิวจากทางบ้าน', subtitle: 'ประสบการณ์จริงจากผู้ใช้ NameMongkol', tag: 'Reviews' }],
    ['about.png', { variant: 'about' }],
    ['privacy.png', { title: 'นโยบายความเป็นส่วนตัว', subtitle: 'PDPA', tag: 'Legal' }],
    ['terms.png', { title: 'ข้อตกลงและเงื่อนไข', subtitle: 'Terms of Service', tag: 'Legal' }],
    ['register.png', { title: 'สมัครสมาชิก', subtitle: 'รับเครดิตฟรี ทันที', tag: 'Register' }],
    ['login.png', { title: 'เข้าสู่ระบบ', subtitle: 'สมาชิก NameMongkol', tag: 'Login' }],
    ['history.png', { variant: 'default', title: 'ประวัติการใช้งาน', subtitle: 'ย้อนดูผลวิเคราะห์และรายการทั้งหมดของคุณ', tag: 'History' }],
    ['topup.png', { title: 'เติมเครดิต', subtitle: 'ใช้งานบริการพรีเมียม', tag: 'Top-up' }],
]);
for (const collection of getPublishedNicknameCollections()) {
    cards.set(`${collection.shareCardKey}.png`, {
        variant: 'default', title: collection.title, subtitle: `${collection.entries.length} ไอเดียจากชุดชื่อเล่นฟรี`,
    });
}
for (const day of Object.keys(DAY_META)) {
    const content = REVIEWED_DAY_WALLPAPERS[day];
    cards.set(`wallpapers-day-${day}.png`, {
        title: dayWallpaperHeading(day),
        subtitle: content ? `${content.meaning} · เลข ${content.code}` : 'ดูภาพและเงื่อนไขก่อนดาวน์โหลด',
        tag: 'Wallpapers',
    });
}
for (const [sign, meta] of Object.entries(ZODIAC_META)) {
    cards.set(`wallpapers-zodiac-${sign}.png`, {
        title: `วอลเปเปอร์${meta.label}`, subtitle: meta.desc.slice(0, 50), tag: 'Wallpapers',
    });
}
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
