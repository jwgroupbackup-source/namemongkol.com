import type { PairAnalysis } from '@/types';
import { getPredictionDefinition } from './getPrediction';

export const AUSPICIOUS_SUMS = [
    9, 14, 15, 19, 24, 36, 40, 41, 42, 44, 45, 46, 50, 51, 54, 55, 56, 59, 60, 63, 64, 65,
    90, 91, 92, 95, 99, 100, 104, 105
];

export type Grade = 'A+' | 'A' | 'B' | 'C';

// Keep existing auspicious sums and also accept every sum shown in green.
export const isAuspiciousSum = (totalScore: number): boolean =>
    AUSPICIOUS_SUMS.includes(totalScore) || getPredictionDefinition(totalScore)?.grade === 'good';

export const calculateGrade = (totalScore: number, pairs: PairAnalysis[]): Grade => {
    const hasRed = pairs.some(p => p.grade === 'bad');

    // RED pairs dominate — grade C regardless of sum
    if (hasRed) {
        return 'C';
    }

    const isGoodSum = isAuspiciousSum(totalScore);

    // No red, but sum is not auspicious → B
    if (!isGoodSum) {
        return 'B';
    }

    // Good sum, no red — check for neutral (orange-equivalent) pairs
    const hasNeutral = pairs.some(p => p.grade === 'neutral');
    if (hasNeutral) {
        return 'A';
    }

    // Good sum, all pairs are good → A+
    return 'A+';
};
