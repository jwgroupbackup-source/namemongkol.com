import 'server-only';
import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { createClient } from '@supabase/supabase-js';

export const nameKey = (value: string) =>
    value.normalize('NFC').replace(/[\s\u200B\u200C\u200D\uFEFF]+/g, '');

// This index is also needed by articles and static fallback lists, where a missing
// meaning is not evidence that the editor has withdrawn a name. Never cache a
// failed/partial lookup as "nothing hidden".
const readWithdrawnPage = unstable_cache(async (offset: number) => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
    if (!url || !key) throw new Error('Cannot verify public name visibility');
    const db = createClient(url, key, { auth: { persistSession: false } });
    const { data, error } = await db.from('auspicious_names').select('name')
        .eq('publication_status', 'hidden').order('name').range(offset, offset + 999);
    // Legacy installations cannot record a withdrawal until the publication
    // columns are installed. Only Postgres' explicit missing-column error is
    // conclusive. A timeout, a permission error or a stale API schema isn't.
    if (offset === 0 && error?.code === '42703' && /\bpublication_status\b/.test(error.message)) return [];
    if (error || !data) throw new Error('Cannot verify withdrawn names');
    return data.map(row => nameKey(row.name));
}, ['withdrawn-name-page-v1'], { revalidate: 3600, tags: ['public-names'] });

export const getWithdrawnNames = cache(async (): Promise<ReadonlySet<string>> => {
    const hidden = new Set<string>();
    for (let offset = 0; ; offset += 1000) {
        const page = await readWithdrawnPage(offset);
        for (const name of page) hidden.add(name);
        if (page.length < 1000) return hidden;
    }
});
