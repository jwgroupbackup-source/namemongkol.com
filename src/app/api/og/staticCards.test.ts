import { expect, test, vi } from 'vitest';
import { meaningDiscoverySeeds } from '@/data/meaningDiscovery';
import { celebrityNameArticles, revisedCelebrityArticles } from '@/data/article-celebrity-names';
import { getPublishedNicknameCollections, nicknameCollectionMetadata } from '@/lib/nicknameCollections';
import { staticOgUrl } from '@/lib/seo';
import { metadata as historyMetadata } from '@/app/history/page';
import { generateStaticParams as wallDays, generateMetadata as dayMetadata } from '@/app/wallpapers/day/[day]/page';
import { generateStaticParams as wallSigns, generateMetadata as signMetadata } from '@/app/wallpapers/zodiac/[sign]/page';
import { GET, generateStaticParams } from './[card]/route';
import { GET as legacyCard } from './route';

vi.mock('server-only', () => ({}));
vi.mock('@/app/history/ClientPage', () => ({ default: () => null }));
vi.mock('@/app/wallpapers/ClientPage', () => ({ default: () => null }));
vi.mock('@/lib/socialImageResponse', () => ({
    socialImageResponse: (params: URLSearchParams) => Response.json(Object.fromEntries(params)),
}));

const requestCard = (card: string) => GET(new Request('https://example.test/api/og/ignored.png?title=untrusted'), {
    params: Promise.resolve({ card }),
});

test('all built-in, editorial and case study images are in the build-time allowlist', async () => {
    const cards = new Set(generateStaticParams().map(({ card }) => card));
    for (const slug of ['default', 'home', 'search', 'premium-search', 'meaning']) {
        expect(cards.has(`${slug}.png`)).toBe(true);
    }
    for (const name of meaningDiscoverySeeds) expect(cards.has(`meaning-${name}.png`)).toBe(true);
    for (const article of [...celebrityNameArticles, ...revisedCelebrityArticles]) {
        const card = `${article.slug}.png`;
        expect(cards.has(card)).toBe(true);
        expect(article.shareImage?.src).toContain(`/api/og/${card}`);
        expect(article.coverImage).toMatch(/^\/images\/articles\/.+\.webp$/);
        expect(await (await requestCard(card)).json()).toEqual(article.shareCard);
    }
});

test('nickname collections and history use prebuilt cards with the same content as existing shared URLs', async () => {
    const cards = new Set(generateStaticParams().map(({ card }) => card));
    async function checkCard(key: string, original: Record<string, string>) {
        expect(cards.has(`${key}.png`)).toBe(true);
        const oldRequest = new Request(`https://example.test/api/og?${new URLSearchParams(original)}`);
        expect(await (await legacyCard(oldRequest)).json()).toEqual(original);
        expect(await (await requestCard(`${key}.png`)).json()).toEqual(original);
    }

    expect(historyMetadata.openGraph?.images).toEqual([staticOgUrl('history')]);
    expect(historyMetadata.robots).toMatchObject({ index: false, follow: false });
    await checkCard('history', {
        variant: 'default', title: 'ประวัติการใช้งาน', subtitle: 'ย้อนดูผลวิเคราะห์และรายการทั้งหมดของคุณ', tag: 'History',
    });
    for (const collection of getPublishedNicknameCollections()) {
        const key = collection.path.slice(1).replaceAll('/', '-');
        const metadata = nicknameCollectionMetadata(collection);
        expect(metadata.openGraph?.images).toEqual([{ url: staticOgUrl(key), width: 1200, height: 630, alt: collection.title }]);
        expect(metadata.twitter?.images).toEqual([staticOgUrl(key)]);
        await checkCard(key, {
            variant: 'default', title: collection.title, subtitle: `${collection.entries.length} ไอเดียจากชุดชื่อเล่นฟรี`,
        });
    }
});

test('fixed public cards use the intended titles even if a query tries to override them', async () => {
    const expected = {
        'name-check': 'วิเคราะห์ชื่อ-นามสกุลฟรี',
        'name-generator': 'สร้างชื่อมงคลด้วย AI Grade A+',
        'name-analysis': 'เช็คชื่อมงคล วิเคราะห์หลายชื่อ',
        'palm-analysis': 'วิเคราะห์ลายมือออนไลน์ด้วย AI ดู 4 เส้นหลักฟรี',
        'aura-analysis': 'วิเคราะห์ออร่าและตัวตนผ่านชื่อ ด้วย AI',
        articles: 'บทความชื่อมงคล',
        wallpapers: 'วอลเปเปอร์มงคลตามวันเกิดและราศี',
    };
    for (const [key, title] of Object.entries(expected)) {
        const card = await (await requestCard(`${key}.png`)).json();
        expect(card.title).toBe(title);
        expect(card.subtitle).toBeTruthy();
    }
    expect((await (await requestCard('phone-analysis.png')).json()).variant).toBe('phone');
    expect((await requestCard('name-check-ชื่อผู้ใช้.png')).status).toBe(404);
});

test('every public wallpaper day and sign shares its own build-time card on both networks', async () => {
    const cards = new Set(generateStaticParams().map(({ card }) => card));
    for (const { day } of await wallDays()) {
        const key = `wallpapers-day-${day}`;
        const metadata = await dayMetadata({ params: Promise.resolve({ day }) });
        expect(cards.has(`${key}.png`)).toBe(true);
        expect(metadata.openGraph?.images).toMatchObject([{ url: staticOgUrl(key) }]);
        expect(metadata.twitter?.images).toEqual(metadata.openGraph?.images);
        const image = await (await requestCard(`${key}.png`)).json();
        expect(metadata.openGraph?.images).toMatchObject([{ alt: `ภาพปก ${image.title}` }]);
    }
    for (const { sign } of await wallSigns()) {
        const key = `wallpapers-zodiac-${sign}`;
        const metadata = await signMetadata({ params: Promise.resolve({ sign }) });
        expect(cards.has(`${key}.png`)).toBe(true);
        expect(metadata.openGraph?.images).toEqual([staticOgUrl(key)]);
        expect(metadata.twitter?.images).toEqual(metadata.openGraph?.images);
    }
});

test('ignores query overrides and does not generate new static images for unknown names', async () => {
    expect((await (await requestCard('search.png')).json()).title).toBe('ค้นหาชื่อมงคล');
    expect((await requestCard('meaning-ชื่อใหม่.png')).status).toBe(404);
});
