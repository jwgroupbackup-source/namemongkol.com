import type { PublicNameRecord } from './publicNames';
import { boyNamesCurated } from '@/data/boyNamesCurated';
import { girlNamesCurated } from '@/data/girlNamesCurated';
import { calculateScore } from '@/utils/calculateScore';
import { analyzePairs } from '@/utils/analyzePairs';
import { calculateGrade } from '@/utils/gradeResult';
import { getSuitableThaksaDays } from '@/utils/analyzeThaksa';

export const reviewedNameKey = (name: string) =>
    name.normalize('NFC').trim().toLowerCase();
const curated = new Map(
    [...boyNamesCurated, ...girlNamesCurated].map((item) => [
        reviewedNameKey(item.name),
        item.meaning,
    ]),
);
export const editorialNameKeys = new Set(curated.keys());
const boyKeys = new Set(boyNamesCurated.map(item => reviewedNameKey(item.name)));
const girlKeys = new Set(girlNamesCurated.map(item => reviewedNameKey(item.name)));

// Keep the reviewed order. A name can belong to both curated lists regardless
// of its database gender, but it must never appear again in discovery.
export function groupReviewedNames(records: readonly PublicNameRecord[]) {
    const all: PublicNameRecord[] = [];
    const boys: PublicNameRecord[] = [];
    const girls: PublicNameRecord[] = [];
    const discovery: PublicNameRecord[] = [];
    for (const item of records) {
        const key = reviewedNameKey(item.name);
        if (editorialNameKeys.has(key)) {
            all.push(item);
            if (boyKeys.has(key)) boys.push(item);
            if (girlKeys.has(key)) girls.push(item);
        } else if (item.gender === 'neutral') {
            discovery.push(item);
        }
    }
    return { all, boys, girls, discovery };
}

export function prepareReviewedNames(
    records: readonly PublicNameRecord[],
): PublicNameRecord[] {
    const seen = new Set<string>();
    const blocked = new Set(
        records
            .filter(
                (item) =>
                    item.meaningStatus && item.meaningStatus !== 'approved',
            )
            .map((item) => reviewedNameKey(item.name)),
    );
    return records.flatMap((item) => {
        const name = item.name.normalize('NFC').trim();
        const key = reviewedNameKey(name);
        const meaning =
            item.meaningStatus === 'approved'
                ? item.meaning?.trim()
                : item.meaningStatus === undefined
                  ? curated.get(key)
                  : undefined;
        if (!name || !meaning || blocked.has(key) || seen.has(key)) return [];
        seen.add(key);
        const numerology = calculateScore(name);
        return [
            {
                ...item,
                name,
                meaning,
                numerology,
                grade: calculateGrade(numerology, analyzePairs(name)),
                suitableDays: getSuitableThaksaDays(name),
                pronunciation:
                    item.pronunciationStatus === 'approved'
                        ? item.pronunciation
                        : undefined,
                pronunciationVariants:
                    item.pronunciationStatus === 'approved'
                        ? item.pronunciationVariants
                        : [],
            },
        ];
    });
}
