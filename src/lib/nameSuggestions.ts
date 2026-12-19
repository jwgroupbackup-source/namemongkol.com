import type { PublicNameReviewStatus } from '@/lib/publicNames';

export type NameSuggestion = {
  name: string;
  pronunciation?: string;
  pronunciationStatus?: PublicNameReviewStatus;
  meaning?: string;
  meaningStatus?: PublicNameReviewStatus;
};

// The public loader replaces the entire array on refresh. Index it once without
// retaining old snapshots, visitor queries or arbitrary result sets.
type SuggestionEntry = { record: NameSuggestion; key: string };
const suggestionIndexes = new WeakMap<readonly NameSuggestion[], SuggestionEntry[]>();
const thai = new Intl.Collator('th');

function getSuggestionIndex(records: readonly NameSuggestion[]) {
  const cached = suggestionIndexes.get(records);
  if (cached) return cached;
  const index = records.map(record => ({ record, key: record.name.toLocaleLowerCase('en') }));
  suggestionIndexes.set(records, index);
  return index;
}

// Accept only records already filtered through the public catalog publication rules.
export function selectNameSuggestions<T extends NameSuggestion>(records: T[], query: string): NameSuggestion[] {
  const term = query.trim().toLocaleLowerCase('en');
  if (term.length < 2 || term.length > 100) return [];
  const rank = (name: string) => name === term ? 0 : name.startsWith(term) ? 1 : 2;
  const seen = new Set<string>();
  return getSuggestionIndex(records)
    .filter(({ key }) => key.includes(term))
    .sort((a, b) => rank(a.key) - rank(b.key) || thai.compare(a.record.name, b.record.name))
    .filter(({ key }) => {
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 8)
    .map(({ record }) => ({
      name: record.name,
      ...(record.pronunciation && record.pronunciationStatus !== 'rejected' ? { pronunciation: record.pronunciation } : {}),
      ...(record.pronunciationStatus ? { pronunciationStatus: record.pronunciationStatus } : {}),
      ...(record.meaning && record.meaningStatus !== 'rejected' ? { meaning: record.meaning } : {}),
      ...(record.meaningStatus ? { meaningStatus: record.meaningStatus } : {}),
    }));
}
