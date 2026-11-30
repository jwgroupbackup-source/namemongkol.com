import { describe, expect, it } from 'vitest';
import type { PairAnalysis } from '@/types';
import { pairDefinitions } from '@/data/pairDefinitions';
import { analyzePairs } from './analyzePairs';
import { analyzeName } from './nameAnalysis';
import { calculateScore } from './calculateScore';
import { calculateGrade } from './gradeResult';
import { getPrediction } from './getPrediction';

const pairsFor = (numbers: string[]): PairAnalysis[] => numbers.map(pair => ({
    pair,
    ...pairDefinitions[pair],
    level: pairDefinitions[pair].grade === 'good' ? 1 : pairDefinitions[pair].grade === 'bad' ? 2 : 0,
}));

describe('grades match green sums and pairs', () => {
    it.each([
        { sum: 26, pairs: ['42', '22', '24', '46', '62', '26'] },
        { sum: 35, pairs: ['42', '26', '64', '45', '51', '14', '49'] },
    ])('returns A+ for sum $sum when every pair is green', ({ sum, pairs }) => {
        const analysis = pairsFor(pairs);
        expect(getPrediction(sum).color).toContain('emerald');
        expect(analysis.every(pair => pair.grade === 'good')).toBe(true);
        expect(calculateGrade(sum, analysis)).toBe('A+');
    });

    it('keeps the first-name analysis and public catalog consistent for คงแคล้ว', () => {
        const name = 'คงแคล้ว';
        expect(calculateScore(name)).toBe(26);
        expect(analyzePairs(name).map(pair => pair.pair)).toEqual(['42', '22', '24', '46', '62', '26']);
        expect(calculateGrade(calculateScore(name), analyzePairs(name))).toBe('A+');
        expect(analyzeName(name)).toMatchObject({ sum: 26, grade: 'A+' });
    });

    it('accepts every green sum, including the display lookup for sums over 99', () => {
        for (let sum = 0; sum <= 250; sum++) {
            if (getPrediction(sum).color.includes('emerald')) {
                expect(calculateGrade(sum, pairsFor(['14', '45'])), `sum ${sum}`).toBe('A+');
            }
        }
    });

    it('retains A for a neutral pair and C for a bad pair even with a green sum', () => {
        expect(calculateGrade(26, pairsFor(['14', '33']))).toBe('A');
        expect(calculateGrade(35, pairsFor(['14', '13']))).toBe('C');
        expect(calculateGrade(25, pairsFor(['14', '45']))).toBe('B');
    });
});
