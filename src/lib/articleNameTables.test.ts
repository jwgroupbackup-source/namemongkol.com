import { describe, expect, it, vi } from 'vitest';
import { articles } from '@/data/articles';
import * as thaksa from '@/utils/analyzeThaksa';
import { articleAbsoluteTitle, enhanceNameArticleTables, loadArticleNameMeanings, textFromCell } from './articleNameTables';

describe('progressive article name search', () => {
    it('computes suitable days once per distinct name per render without reusing row content', () => {
        const table = (meaning: string) => `<table><tr><th>ชื่อจริง</th><th>ความหมาย</th></tr><tr><td>ดลพร</td><td>${meaning}</td></tr></table>`;
        const outside = table('นอกหมวด');
        const html = `<section id="charm">${table('หนึ่ง')}${table('สอง')}</section>`
            + `<div id="other">${outside}</div><section id="wealth">${table('สาม')}</section>`;
        const analyze = vi.spyOn(thaksa, 'getSuitableThaksaDays');
        try {
            const slug = 'monday-girl-names-2569-no-sara';
            const result = enhanceNameArticleTables(html, slug);
            expect(analyze).toHaveBeenCalledTimes(1);
            expect(result).toMatchObject({ total: 3, unique: 1 });
            expect(result.groups.map(group => group.id)).toEqual(['charm', 'charm', 'wealth']);
            expect(result.html).toContain('data-name-search="ดลพร หนึ่ง " data-name-group="charm"');
            expect(result.html).toContain('data-name-search="ดลพร สอง " data-name-group="charm"');
            expect(result.html).toContain('data-name-search="ดลพร สาม " data-name-group="wealth"');
            expect(result.html).toContain(outside);
            enhanceNameArticleTables(html, slug);
            expect(analyze).toHaveBeenCalledTimes(2);
        } finally {
            analyze.mockRestore();
        }
    });
    it('keeps all article rows available when optional meaning data fails and skips that lookup for other articles', async () => {
        const article = articles.find(article => article.slug === 'monday-girl-names-2569-no-sara')!;
        const unavailable = vi.fn(async () => { throw new Error('catalog unavailable'); });
        const result = enhanceNameArticleTables(article.content, article.slug, await loadArticleNameMeanings(article.slug, unavailable));
        expect(result.total).toBe(400);
        expect(result.html).toContain('data-name-search=');
        expect(result.html).toContain('รอตรวจคำอ่าน');
        expect(result.html).not.toContain('href="/meaning/');
        unavailable.mockClear();
        expect(await loadArticleNameMeanings('other', unavailable)).toEqual([]);
        expect(unavailable).not.toHaveBeenCalled();
    });
    it('preserves every original Monday row in HTML and reports the actual distinct names', () => {
        const article = articles.find(article => article.slug === 'monday-girl-names-2569-no-sara')!;
        const result = enhanceNameArticleTables(article.content, article.slug, [{ name: 'ดลพร', path: '/meaning/test', pronunciation: 'ดน-พอน' }]);
        expect(result.total).toBe(400); expect(result.unique).toBe(348);
        expect(result.suitable).toBeGreaterThan(0); expect(result.suitable).toBeLessThan(result.total);
        expect(result.groups.map(group => group.count)).toEqual([100, 100, 100, 100]);
        expect(result.html.match(/data-name-row\b/g)).toHaveLength(400);
        expect(result.html).toContain('รอตรวจคำอ่าน');
        expect(result.html).toContain('href="/meaning/test"');
        expect(result.html).toContain('ดน-พอน');
        expect(result.html.match(/class="name-table-analysis"/g)).toHaveLength(400);
        expect(result.html.match(/&amp;day=monday"/g)).toHaveLength(400);
        expect(result.html).toContain('data-name-suitable="false"');
        expect(result.day).toBe('monday');
    });
    it('groups all 180 unique Sunday names by their actual topic and preserves the source readings and meanings', () => {
        const article = articles.find(article => article.slug === 'sunday-boy-names-2569-avoid-kalakini')!;
        const result = enhanceNameArticleTables(article.content, article.slug, [
            { name: 'ธนเดช', path: '/meaning/test', pronunciation: 'คำอ่านอื่น', meaning: 'ความหมายอื่น' },
        ]);
        expect(result).toMatchObject({ total: 180, unique: 180, suitable: 180, day: 'sunday' });
        expect(result.groups.map(group => group.id)).toEqual(['leader', 'wealth', 'wisdom', 'modern']);
        expect(result.html.match(/<section id="[^"]+" data-name-section/g)).toHaveLength(4);
        expect(result.html.match(/&amp;day=sunday"/g)).toHaveLength(180);
        expect(result.html).toContain('href="/meaning/test"');
        expect(result.html).not.toMatch(/คำอ่านอื่น|ความหมายอื่น|รอตรวจคำอ่าน/);

        const groupLabels: Record<string, string> = {
            leader: 'อำนาจ บารมี และภาวะผู้นำ',
            wealth: 'ทรัพย์ ความมั่นคง และความเจริญ',
            wisdom: 'ปัญญา ความคิด และผู้ใหญ่เกื้อหนุน',
            modern: 'ชื่อเท่ เรียกง่าย และภาพลักษณ์ดี',
        };
        let index = 0;
        for (const group of result.groups) {
            const section = article.content.split(`<section id="${group.id}"`)[1].split('</section>')[0];
            const rows = [...section.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].slice(1);
            expect(rows.length).toBeGreaterThan(0);
            expect(rows).toHaveLength(group.count);
            for (const row of rows) {
                const [number, name, reading, meaning, label] = [...row[1].matchAll(/<td\b[^>]*>(.*?)<\/td>/g)]
                    .map(cell => textFromCell(cell[1]));
                expect(Number(number)).toBe(++index);
                expect(name).not.toMatch(/[ศษสหฬฮ]/);
                expect(reading).toBeTruthy();
                expect(meaning).toBeTruthy();
                expect(label).toBe(groupLabels[group.id]);
                expect(result.html).toContain(`data-name-search="${name} ${meaning} ${reading}" data-name-group="${group.id}"`);
                expect(result.html).toContain(`data-name-field="reading">${reading}</td>`);
                expect(result.html).toContain(`data-name-field="meaning">${meaning}</td>`);
            }
        }
        expect(index).toBe(180);
    });
    it('keeps Sunday pronunciations searchable without a catalog', async () => {
        const article = articles.find(article => article.slug === 'sunday-boy-names-2569-avoid-kalakini')!;
        const links = await loadArticleNameMeanings(article.slug, async () => { throw new Error('offline'); });
        const result = enhanceNameArticleTables(article.content, article.slug, links);
        expect(result.html).toContain('ทะ-นะ-เดด');
        expect(result.html).not.toContain('รอตรวจคำอ่าน');
        expect(result.html.match(/data-name-search=/g)).toHaveLength(180);
    });
    it('does not turn English transliterations into verified Thai pronunciations or invent meaning links', () => {
        const article = articles.find(article => article.slug === '100-auspicious-women-names-2026')!;
        const result = enhanceNameArticleTables(article.content, article.slug);
        expect(result.total).toBeGreaterThanOrEqual(100);
        expect(result.groups).toHaveLength(6);
        expect(result.day).toBeUndefined();
        expect(result.html).not.toContain('&amp;day=');
        expect(result.html).not.toContain('href="/meaning/');
        expect(result.html).toContain('Nalin');
    });
    it('leaves other articles unchanged and emits one brand suffix', () => {
        expect(enhanceNameArticleTables('<table>other</table>', 'other').html).toBe('<table>other</table>');
        for (const value of ['ชื่อมงคล', 'ชื่อมงคล | NameMongkol', 'ชื่อมงคล | NameMongkol | NameMongkol']) expect(articleAbsoluteTitle(value)).toBe('ชื่อมงคล | NameMongkol');
    });
});
