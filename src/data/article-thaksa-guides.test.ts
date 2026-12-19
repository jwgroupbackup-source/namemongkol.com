import { describe, expect, it } from 'vitest';
import { analyzeThaksa } from '@/utils/analyzeThaksa';
import { getAstrologicalDay } from '@/utils/premiumAnalysisUtils';
import { articles } from './articles';
import { articleAnswerProfiles } from './articleTrust';
import { thaksaConfig } from './thaksaConfig';
import { thaksaMeanings } from './thaksaMeanings';

const lookup = articles.find(a => a.slug === 'forbidden-letters-kalakini')!;
const guide = articles.find(a => a.slug === 'thaksa-pakorn-naming-guide')!;

function readRows(content: string) {
    return [...content.matchAll(/<th scope="row">(.+?)<\/th><td>(.+?)<\/td>/g)]
        .map(([, label, letters]) => [label, letters.replace(/<[^>]*>/g, '')]);
}

describe('Thaksa articles', () => {
    it('matches every birthday group in the free checker, including the Monday marks', () => {
        const rows = readRows(lookup.content);
        expect(rows).toHaveLength(8);
        for (const [key, day] of Object.entries(thaksaConfig)) {
            const label = day.name.replace(/^วัน/, '').replace(/\/ราหู|[ ()]/g, '');
            const row = rows.find(([name]) => name === label);
            expect(row).toBeDefined();
            if (key === 'monday') {
                const marks = lookup.content.split('id="monday-marks"')[1].split('</ul>')[0];
                const tokens = marks.replace(/<[^>]*>/g, ' ').replaceAll('◌', '').split(/\s+/);
                for (const char of day.kali) expect(tokens).toContain(char);
            } else {
                expect(row?.[1]).toBe(day.kali.join(' '));
            }
        }
    });

    it('shows Monday groups as labelled in the results panel', () => {
        const rows = readRows(guide.content);
        expect(rows).toHaveLength(8);
        for (const [key, chars] of Object.entries(thaksaConfig.monday)) {
            if (!Array.isArray(chars)) continue;
            const label = thaksaMeanings[key].label;
            expect(rows).toContainEqual([label, key === 'kali' ? 'รูปสระ อ และเครื่องหมาย' : chars.join(' ')]);
        }
    });

    it('uses examples that agree with the name checker', () => {
        expect(analyzeThaksa('ธนกร', 'monday')?.analysis).toMatchObject({ si: ['ธ', 'น'], borivan: ['ก'], ussaha: ['ร'], kali: [] });
        expect(analyzeThaksa('ธนพล', 'monday')?.analysis).toMatchObject({ si: ['ธ', 'น'], mula: ['พ'], ussaha: ['ล'], kali: [] });
        expect(analyzeThaksa('ธนกร', 'tuesday')?.analysis).toMatchObject({ dech: ['ธ', 'น'], kali: ['ก'] });
        expect(analyzeThaksa('นนท์', 'monday')?.analysis.si).toEqual(['น', 'ท']);
        expect(analyzeThaksa('ธนา', 'monday')?.kaliChars).toEqual(['า']);
        expect(analyzeThaksa('กานต์', 'monday')?.kaliChars).toEqual(['า', '์']);
    });

    it('distinguishes both day boundaries in the Wednesday example', () => {
        const wed = new Date(2026, 0, 7);
        const thu = new Date(2026, 0, 8);
        expect(getAstrologicalDay(wed, '05:59')).toBe('tuesday');
        expect(getAstrologicalDay(wed, '06:00')).toBe('wednesday');
        expect(analyzeThaksa('มานะ', getAstrologicalDay(wed, '17:59'))?.kaliChars).toEqual([]);
        expect(analyzeThaksa('มานะ', getAstrologicalDay(wed, '18:00'))?.kaliChars).toEqual(['ม']);
        expect(getAstrologicalDay(thu, '05:59')).toBe('wednesday_night');
        expect(getAstrologicalDay(thu, '06:00')).toBe('thursday');
    });

    it('preserves existing anchor links and points readers to the live tool and complementary article', () => {
        for (const id of ['article-section-1', 'article-section-2', 'monday-marks']) expect(lookup.content).toContain('id="' + id + '"');
        for (const id of ['what-is-thaksa', 'kalakini-enemy-letters', 'full-thaksa-table', 'techniques-avoid-kalakini', 'thaksa-examples', 'thaksa-vs-numerology', 'faq-thaksa']) {
            expect(guide.content).toContain('id="' + id + '"');
        }
        for (const [article, other] of [[lookup, guide], [guide, lookup]]) {
            expect(article.content).toContain('href="/name-check"');
            expect(article.content).toContain('href="/articles/' + other.slug + '"');
            expect(articleAnswerProfiles[article.slug].reviewedAt).toBe(article.dateModified);
        }
    });
});
