import { describe, expect, it } from 'vitest';
import { thaksaConfig } from '@/data/thaksaConfig';
import { analyzeThaksa, getSuitableThaksaDays } from './analyzeThaksa';

describe('suitable thaksa days', () => {
    it('matches the full analysis for every Thai character, marks, and compound names', () => {
        const inputs = [
            '', 'ธนกร', 'ณิชา', 'ฤๅดี', 'ฤาดี', 'ฦๅ', 'อำนาจมั่นคง', 'ก์', 'ก่',
            ' ก ข ', 'Alice', '😀',
            ...Array.from({ length: 0x0e5b - 0x0e01 + 1 }, (_, index) => String.fromCharCode(0x0e01 + index)),
        ];
        for (const name of inputs) {
            const expected = Object.keys(thaksaConfig).filter(day => analyzeThaksa(name, day, '')?.hasKali === false);
            expect(getSuitableThaksaDays(name), name).toEqual(expected);
        }
    });
});
