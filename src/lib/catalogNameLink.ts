import type { DayKey } from '@/types';

export function catalogNameLink(name: string, day?: DayKey | 'all'): string {
    const href = `/name-check?name=${encodeURIComponent(name)}&source=catalog`;
    return day && day !== 'all' ? `${href}&day=${encodeURIComponent(day)}` : href;
}
