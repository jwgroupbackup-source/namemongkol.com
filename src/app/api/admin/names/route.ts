/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextResponse } from 'next/server';
import { expireNameVisibility } from '@/lib/publicNameInvalidation';
import { revalidateNameTableArticles } from '@/lib/articleNameTableCache';
import { createClient as createServiceClient } from '@supabase/supabase-js';
import { createClient } from '@/utils/supabaseServer';
import { adminServiceKey } from '@/lib/adminServiceKey';
import { thaksaConfig, type DayKey } from '@/data/thaksa';
import { isThaiNameInitial } from '@/data/thaiInitials';
import {
    analyzeNameRoots,
    buildMeaningBatchPrompt,
    canGenerateMeaningDraft,
    parseGeminiMeaningBatchResponse,
} from '@/lib/nameMeaningDraft';
import {
    getLinguisticEvidenceIssues,
    getPublicationPronunciationIssues,
    getPronunciationApprovalIssues,
    normalizePronunciationText,
    normalizePronunciationVariants,
} from '@/lib/thaiPronunciation';
import { queryAllPublicNames, type PublicNameGender } from '@/lib/publicNames';
import { buildPublicNamesCsv } from '@/lib/publicNamesCsv';

const PAGE_SIZE = 1000;
const INSERT_BATCH_SIZE = 500;
const MEANING_BATCH_SIZE = 20;
const MEANING_STATUSES = ['pending', 'draft', 'approved', 'rejected'] as const;
type MeaningStatus = typeof MEANING_STATUSES[number];
const PRONUNCIATION_STATUSES = ['pending', 'draft', 'approved', 'rejected'] as const;
type PronunciationStatus = typeof PRONUNCIATION_STATUSES[number];

type MeaningImportRecord = {
    name: string;
    pronunciation?: string;
    meaning?: string;
    gender?: 'male' | 'female' | 'neutral';
};

function getBangkokDateStamp(date = new Date()): string {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Bangkok',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(date);
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${values.year}-${values.month}-${values.day}`;
}

// Removed names need a durable visibility record. Otherwise a static list or
// an article containing that name will publish it again on the next rebuild.
const REMOVED_BY_IMPORT = 'catalog-replacement';
const FILTER_BATCH_SIZE = 80; // URL-encoded Thai names and UUIDs must fit in the request URL.
async function restoreImportedNames(supabase: Awaited<ReturnType<typeof createClient>>, names: string[]) {
    let restored = 0;
    for (let i = 0; i < names.length; i += FILTER_BATCH_SIZE) {
        // Never undo an editor's explicit decision to hide a name.
        const { data, error } = await supabase.from('auspicious_names')
            .update({ publication_status: 'published', publication_reason: null, publication_reviewed_at: null })
            .eq('publication_status', 'hidden').eq('publication_reason', REMOVED_BY_IMPORT)
            .in('name', names.slice(i, i + FILTER_BATCH_SIZE)).select('name');
        if (error) throw error;
        restored += data?.length ?? 0;
    }
    return restored;
}

async function readCatalog(supabase: Awaited<ReturnType<typeof createClient>>, allowLegacyRead = false) {
    const names: { id: string; name: string; publication_status: string; publication_reason: string | null }[] = [];
    let from = 0;
    let legacy = false;

    while (true) {
        const table = supabase.from('auspicious_names');
        const { data, error } = legacy
            ? await table.select('id, name').order('name').range(from, from + PAGE_SIZE - 1)
            : await table.select('id, name, publication_status, publication_reason').order('name').range(from, from + PAGE_SIZE - 1);

        if (allowLegacyRead && !legacy && from === 0 && error?.code === '42703' && /publication_status/.test(error.message)) {
            legacy = true;
            continue;
        }
        if (error) throw error;
        const batch = data ?? [];
        for (const row of batch) {
            names.push({
                id: row.id, name: row.name,
                publication_status: 'publication_status' in row && row.publication_status === 'hidden' ? 'hidden' : 'published',
                publication_reason: 'publication_reason' in row && typeof row.publication_reason === 'string' ? row.publication_reason : null,
            });
        }

        if (batch.length < PAGE_SIZE) {
            break;
        }

        from += PAGE_SIZE;
    }

    return names;
}

async function requireAdmin(supabase: any) {
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
        return { error: NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 }) };
    }

    const { data: profile } = await supabase
        .from('user_profiles')
        .select('role')
        .eq('id', user.id)
        .single();

    if (profile?.role !== 'admin') {
        return { error: NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 }) };
    }

    return { user };
}

async function getGeminiApiKey(session: Awaited<ReturnType<typeof createClient>>) {
    if (process.env.GEMINI_API_KEY?.trim()) return process.env.GEMINI_API_KEY.trim();

    let service = session;
    if (process.env.NEXT_PUBLIC_CF_STAGING !== '1') {
        const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
        const key = await adminServiceKey();
        if (!url || !key) return null;
        service = createServiceClient(url, key, { auth: { persistSession: false } });
    }
    const { data } = await service
        .from('app_secrets')
        .select('value')
        .eq('key', 'gemini_api_key')
        .maybeSingle();
    return typeof data?.value === 'string' && data.value.trim() ? data.value.trim() : null;
}

function normalizeMeaningRecord(value: unknown): MeaningImportRecord | null {
    if (!value || typeof value !== 'object') return null;
    const input = value as Record<string, unknown>;
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    if (!name) return null;
    const meaning = typeof input.meaning === 'string' ? input.meaning.trim() : '';
    const pronunciation = normalizePronunciationText(input.pronunciation);
    const gender = input.gender === 'male' || input.gender === 'female' ? input.gender : 'neutral';
    return { name, pronunciation: pronunciation || undefined, meaning: meaning || undefined, gender };
}

async function generateMeaningDrafts(supabase: any, ids?: string[]) {
    let query = supabase
        .from('auspicious_names')
        .select('id, name')
        .eq('meaning_status', 'pending')
        .is('meaning_review_notes', null)
        .order('created_at', { ascending: true })
        .limit(MEANING_BATCH_SIZE);

    if (ids?.length) query = query.in('id', ids.slice(0, MEANING_BATCH_SIZE));
    const { data, error } = await query;
    if (error) throw error;

    const rows = (data ?? []) as Array<{ id: string; name: string }>;
    const analyzed = rows.map((row) => ({ ...row, coverage: analyzeNameRoots(row.name) }));
    const eligible = analyzed.filter((row) => canGenerateMeaningDraft(row.coverage));
    const blocked = analyzed.filter((row) => !canGenerateMeaningDraft(row.coverage));

    await Promise.all(blocked.map((row) => supabase
        .from('auspicious_names')
        .update({
            meaning_review_notes: `รอตรวจรากศัพท์: coverage ${Math.round(row.coverage.coverage * 100)}%`,
            meaning_source: 'roots',
        })
        .eq('id', row.id)));

    if (eligible.length === 0) return { processed: rows.length, drafted: 0, blocked: blocked.length };

    const apiKey = await getGeminiApiKey(supabase);
    if (!apiKey) throw new Error('Gemini API key is not configured');

    const model = process.env.GEMINI_TEXT_MODEL || 'gemini-2.5-flash-lite';
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            contents: [{ parts: [{ text: buildMeaningBatchPrompt(eligible) }] }],
            generationConfig: { temperature: 0.2, maxOutputTokens: 4096, responseMimeType: 'application/json' },
        }),
    });
    if (!response.ok) throw new Error(`Gemini request failed (${response.status})`);

    const payload = await response.json();
    const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof rawText !== 'string') throw new Error('Gemini returned an empty response');

    let decoded: unknown;
    try {
        decoded = JSON.parse(rawText);
    } catch {
        throw new Error('Gemini returned invalid JSON');
    }
    const drafts = parseGeminiMeaningBatchResponse(decoded);
    if (!drafts) throw new Error('Gemini response did not match the meaning schema');

    const eligibleById = new Map(eligible.map((row) => [row.id, row]));
    const acceptedDrafts = drafts.filter((draft) => eligibleById.has(draft.id));
    await Promise.all(acceptedDrafts.map((draft) => {
        const row = eligibleById.get(draft.id)!;
        const roots = row.coverage.roots.map((entry) => entry.root).join(' + ');
        return supabase
            .from('auspicious_names')
            .update({
                meaning_draft: draft.meaning,
                meaning_status: 'draft',
                meaning_source: 'roots+gemini',
                meaning_review_notes: `รากศัพท์: ${roots} | coverage ${Math.round(row.coverage.coverage * 100)}%`,
            })
            .eq('id', draft.id);
    }));

    return { processed: rows.length, drafted: acceptedDrafts.length, blocked: blocked.length };
}

/** Trim + dedupe names from raw input, return unique list and stats */
function sanitizeNames(raw: string[]): { unique: string[]; received: number; duplicatesInPayload: number; invalid: number } {
    const received = raw.length;
    let invalid = 0;
    const seen = new Set<string>();
    const unique: string[] = [];

    for (const r of raw) {
        const trimmed = typeof r === 'string' ? r.trim() : '';
        if (trimmed.length === 0) {
            invalid++;
            continue;
        }
        if (seen.has(trimmed)) {
            continue;
        }
        seen.add(trimmed);
        unique.push(trimmed);
    }

    const duplicatesInPayload = received - invalid - unique.length;
    return { unique, received, duplicatesInPayload, invalid };
}

export async function GET(req: Request) {
    try {
        const supabase = await createClient();
        const auth = await requireAdmin(supabase);
        if ('error' in auth && auth.error) return auth.error;

        const { searchParams } = new URL(req.url);
        if (searchParams.get('view') === 'csv') {
            const rawDay = searchParams.get('day') ?? 'all';
            const rawGender = searchParams.get('gender') ?? 'all';
            const rawInitial = searchParams.get('initial')?.trim() || 'all';

            if (rawDay !== 'all' && !(rawDay in thaksaConfig)) {
                return NextResponse.json({ success: false, error: 'Invalid day filter' }, { status: 400 });
            }
            if (!['all', 'male', 'female', 'neutral'].includes(rawGender)) {
                return NextResponse.json({ success: false, error: 'Invalid gender filter' }, { status: 400 });
            }
            if (rawInitial !== 'all' && !isThaiNameInitial(rawInitial)) {
                return NextResponse.json({ success: false, error: 'Invalid initial filter' }, { status: 400 });
            }

            const records = await queryAllPublicNames({
                day: rawDay as DayKey | 'all',
                gender: rawGender as PublicNameGender | 'all',
                initial: rawInitial,
            });
            const csv = buildPublicNamesCsv(records);
            const dateStamp = getBangkokDateStamp();
            const localizedFilename = `รายชื่อมงคล-search-${dateStamp}.csv`;

            return new NextResponse(csv, {
                headers: {
                    'Content-Type': 'text/csv; charset=utf-8',
                    'Content-Disposition': `attachment; filename="namemongkol-search-${dateStamp}.csv"; filename*=UTF-8''${encodeURIComponent(localizedFilename)}`,
                    'Cache-Control': 'private, no-store',
                    'X-Content-Type-Options': 'nosniff',
                },
            });
        }

        if (searchParams.get('view') === 'pronunciation-review') {
            const rawStatus = searchParams.get('status');
            const status = PRONUNCIATION_STATUSES.includes(rawStatus as PronunciationStatus)
                ? rawStatus as PronunciationStatus
                : 'pending';
            const search = searchParams.get('q')?.trim() ?? '';
            const page = Math.max(1, Number.parseInt(searchParams.get('page') ?? '1', 10) || 1);
            const pageSize = 30;
            const from = (page - 1) * pageSize;

            let recordsQuery = supabase
                .from('auspicious_names')
                .select('id, name, pronunciation, pronunciation_draft, pronunciation_variants, pronunciation_status, pronunciation_source, pronunciation_evidence, pronunciation_review_notes, publication_status, publication_reason, publication_evidence, updated_at', { count: 'exact' })
                .eq('pronunciation_status', status)
                .order('updated_at', { ascending: false })
                .range(from, from + pageSize - 1);
            if (search) recordsQuery = recordsQuery.ilike('name', `%${search}%`);

            const countQueries = PRONUNCIATION_STATUSES.map((item) => supabase
                .from('auspicious_names')
                .select('*', { count: 'exact', head: true })
                .eq('pronunciation_status', item));
            const [recordsResult, ...countResults] = await Promise.all([recordsQuery, ...countQueries]);
            if (recordsResult.error) throw recordsResult.error;

            return NextResponse.json({
                success: true,
                records: recordsResult.data ?? [],
                counts: Object.fromEntries(PRONUNCIATION_STATUSES.map((item, index) => [
                    item,
                    countResults[index]?.count ?? 0,
                ])),
                total: recordsResult.count ?? 0,
                page,
                pageSize,
            });
        }

        if (searchParams.get('view') === 'meaning-review') {
            const rawStatus = searchParams.get('status');
            const status = MEANING_STATUSES.includes(rawStatus as MeaningStatus)
                ? rawStatus as MeaningStatus
                : 'pending';
            const search = searchParams.get('q')?.trim() ?? '';
            const page = Math.max(1, Number.parseInt(searchParams.get('page') ?? '1', 10) || 1);
            const pageSize = 30;
            const from = (page - 1) * pageSize;

            let recordsQuery = supabase
                .from('auspicious_names')
                .select('id, name, gender, meaning, meaning_draft, meaning_status, meaning_source, meaning_evidence, meaning_review_notes, updated_at', { count: 'exact' })
                .eq('meaning_status', status)
                .order('updated_at', { ascending: false })
                .range(from, from + pageSize - 1);
            if (search) recordsQuery = recordsQuery.ilike('name', `%${search}%`);

            const countQueries = MEANING_STATUSES.map((item) => supabase
                .from('auspicious_names')
                .select('*', { count: 'exact', head: true })
                .eq('meaning_status', item));
            const [recordsResult, ...countResults] = await Promise.all([recordsQuery, ...countQueries]);
            if (recordsResult.error) throw recordsResult.error;

            const counts = Object.fromEntries(MEANING_STATUSES.map((item, index) => [
                item,
                countResults[index]?.count ?? 0,
            ]));

            return NextResponse.json({
                success: true,
                records: recordsResult.data ?? [],
                counts,
                total: recordsResult.count ?? 0,
                page,
                pageSize,
            });
        }

        const names = (await readCatalog(supabase, true))
            .filter(row => row.publication_status !== 'hidden' || row.publication_reason !== REMOVED_BY_IMPORT)
            .map(row => row.name);

        return NextResponse.json({
            success: true,
            count: names.length,
            names: names
        });
    } catch (error: any) {
        console.error('Fetch error:', error);
        return NextResponse.json({ success: false, error: 'Failed to read names' }, { status: 500 });
    }
}

export async function POST(req: Request) {
    try {
        const supabase = await createClient();

        const auth = await requireAdmin(supabase);
        if ('error' in auth && auth.error) return auth.error;

        const body = await req.json();
        const action = typeof body.action === 'string' ? body.action : '';

        if (action === 'review_pronunciation') {
            const id = typeof body.id === 'string' ? body.id : '';
            const decision = body.decision === 'approved' || body.decision === 'rejected' ? body.decision : null;
            const draft = normalizePronunciationText(body.pronunciationDraft);
            const variants = normalizePronunciationVariants(body.pronunciationVariants);
            const evidence = body.pronunciationEvidence && typeof body.pronunciationEvidence === 'object' ? body.pronunciationEvidence : {};
            const issues = getPronunciationApprovalIssues(draft, variants, evidence);
            if (!id || !decision || (decision === 'approved' && issues.length > 0)) {
                return NextResponse.json({
                    success: false,
                    error: issues.length > 0 ? `คำอ่านยังไม่พร้อมเผยแพร่: ${issues.join(', ')}` : 'Invalid review payload',
                }, { status: 400 });
            }

            const update = decision === 'approved'
                ? {
                    pronunciation: draft,
                    pronunciation_draft: draft,
                    pronunciation_variants: variants,
                    pronunciation_evidence: evidence,
                    pronunciation_status: 'approved',
                    pronunciation_source: 'manual-admin',
                    pronunciation_review_notes: null,
                    pronunciation_reviewed_at: new Date().toISOString(),
                    pronunciation_reviewed_by: auth.user.id,
                }
                : {
                    pronunciation: null,
                    pronunciation_draft: draft || null,
                    pronunciation_variants: variants,
                    pronunciation_evidence: evidence,
                    pronunciation_status: 'rejected',
                    pronunciation_source: 'manual-admin',
                    pronunciation_reviewed_at: new Date().toISOString(),
                    pronunciation_reviewed_by: auth.user.id,
                };
            const { error } = await supabase.from('auspicious_names').update(update).eq('id', id);
            if (error) throw error;
            return NextResponse.json({ success: true });
        }

        if (action === 'save_pronunciation_draft') {
            const id = typeof body.id === 'string' ? body.id : '';
            const draft = normalizePronunciationText(body.pronunciationDraft);
            const variants = normalizePronunciationVariants(body.pronunciationVariants);
            const evidence = body.pronunciationEvidence && typeof body.pronunciationEvidence === 'object' ? body.pronunciationEvidence : {};
            const issues = getPronunciationApprovalIssues(draft, variants, evidence);
            if (!id || !draft) {
                return NextResponse.json({ success: false, error: 'Invalid pronunciation draft' }, { status: 400 });
            }
            const { error } = await supabase
                .from('auspicious_names')
                .update({
                    pronunciation: null,
                    pronunciation_draft: draft,
                    pronunciation_variants: variants,
                    pronunciation_evidence: evidence,
                    pronunciation_status: 'draft',
                    pronunciation_source: 'manual-admin-draft',
                    pronunciation_review_notes: issues.length > 0 ? `รอตรวจ: ${issues.join(', ')}` : null,
                    pronunciation_reviewed_at: null,
                    pronunciation_reviewed_by: null,
                })
                .eq('id', id);
            if (error) throw error;
            return NextResponse.json({ success: true, issues });
        }

        if (action === 'set_name_publication') {
            const id = typeof body.id === 'string' ? body.id : '';
            const publicationStatus = body.publicationStatus === 'published' || body.publicationStatus === 'hidden'
                ? body.publicationStatus
                : null;
            const reason = typeof body.publicationReason === 'string' ? body.publicationReason.trim() : '';
            const evidence = body.publicationEvidence && typeof body.publicationEvidence === 'object'
                ? body.publicationEvidence
                : {};
            if (!id || !publicationStatus || !reason || reason === REMOVED_BY_IMPORT) {
                return NextResponse.json({ success: false, error: 'Invalid publication payload' }, { status: 400 });
            }

            if (publicationStatus === 'published') {
                const { data: current, error: readError } = await supabase
                    .from('auspicious_names')
                    .select('pronunciation, pronunciation_status, pronunciation_variants, pronunciation_evidence')
                    .eq('id', id)
                    .single();
                if (readError) throw readError;
                const issues = getPronunciationApprovalIssues(
                    current?.pronunciation,
                    current?.pronunciation_variants,
                    current?.pronunciation_evidence,
                );
                if (current?.pronunciation_status !== 'approved' || issues.length > 0) {
                    return NextResponse.json({
                        success: false,
                        error: `ยังเผยแพร่ชื่อไม่ได้: ${issues.join(', ') || 'คำอ่านยังไม่ได้รับอนุมัติ'}`,
                    }, { status: 400 });
                }
            }

            const { data: changed, error } = await supabase
                .from('auspicious_names')
                .update({
                    publication_status: publicationStatus,
                    publication_reason: reason,
                    publication_evidence: evidence,
                    publication_reviewed_at: new Date().toISOString(),
                })
                .eq('id', id).select('name').single();
            if (error) throw error;
            if (publicationStatus === 'hidden') {
                expireNameVisibility();
                await revalidateNameTableArticles(supabase, [changed.name]);
            }
            return NextResponse.json({ success: true });
        }

        if (action === 'generate_meaning_drafts') {
            const ids = Array.isArray(body.ids)
                ? body.ids.filter((id: unknown): id is string => typeof id === 'string').slice(0, MEANING_BATCH_SIZE)
                : undefined;
            const result = await generateMeaningDrafts(supabase, ids);
            return NextResponse.json({ success: true, ...result });
        }

        if (action === 'review_meaning') {
            const id = typeof body.id === 'string' ? body.id : '';
            const decision = body.decision === 'approved' || body.decision === 'rejected' ? body.decision : null;
            const draft = typeof body.meaningDraft === 'string' ? body.meaningDraft.trim() : '';
            const evidence = body.meaningEvidence && typeof body.meaningEvidence === 'object' ? body.meaningEvidence : {};
            const evidenceIssues = getLinguisticEvidenceIssues(evidence);
            if (!id || !decision || (decision === 'approved' && (draft.length < 3 || evidenceIssues.length > 0))) {
                return NextResponse.json({ success: false, error: 'Invalid review payload' }, { status: 400 });
            }

            const update = decision === 'approved'
                ? {
                    meaning: draft,
                    meaning_draft: draft,
                    meaning_evidence: evidence,
                    meaning_status: 'approved',
                    meaning_reviewed_at: new Date().toISOString(),
                    meaning_reviewed_by: auth.user.id,
                }
                : {
                    meaning: null,
                    meaning_status: 'rejected',
                    meaning_evidence: evidence,
                    meaning_reviewed_at: new Date().toISOString(),
                    meaning_reviewed_by: auth.user.id,
                };
            const { error } = await supabase.from('auspicious_names').update(update).eq('id', id);
            if (error) throw error;
            return NextResponse.json({ success: true });
        }

        if (action === 'save_meaning_draft') {
            const id = typeof body.id === 'string' ? body.id : '';
            const draft = typeof body.meaningDraft === 'string' ? body.meaningDraft.trim() : '';
            const evidence = body.meaningEvidence && typeof body.meaningEvidence === 'object' ? body.meaningEvidence : {};
            if (!id || draft.length < 3) {
                return NextResponse.json({ success: false, error: 'Invalid draft payload' }, { status: 400 });
            }
            const { error } = await supabase
                .from('auspicious_names')
                .update({ meaning_draft: draft, meaning_evidence: evidence, meaning_status: 'draft', meaning_source: 'manual' })
                .eq('id', id);
            if (error) throw error;
            return NextResponse.json({ success: true });
        }

        const { names, mode = 'append' } = body;
        const importedRecords: MeaningImportRecord[] = Array.isArray(body.records)
            ? body.records.map(normalizeMeaningRecord).filter((record: MeaningImportRecord | null): record is MeaningImportRecord => Boolean(record))
            : [];
        const invalidPronunciationRecord = importedRecords.find((record) =>
            record.pronunciation && getPublicationPronunciationIssues(record.pronunciation).length > 0);
        if (invalidPronunciationRecord?.pronunciation) {
            return NextResponse.json({
                success: false,
                error: `คำอ่านของ ${invalidPronunciationRecord.name} ยังไม่พร้อมเผยแพร่: ${getPublicationPronunciationIssues(invalidPronunciationRecord.pronunciation).join(', ')}`,
            }, { status: 400 });
        }
        const rawNames = Array.isArray(names) ? names : importedRecords.map((record) => record.name);

        if (!Array.isArray(rawNames)) {
            return NextResponse.json({ success: false, error: 'Invalid data format' }, { status: 400 });
        }

        if (mode !== 'append' && mode !== 'replace') {
            return NextResponse.json({ success: false, error: 'Invalid mode. Use "append" or "replace".' }, { status: 400 });
        }

        // Sanitize: trim + dedupe within payload
        const { unique, received, duplicatesInPayload, invalid } = sanitizeNames(rawNames);
        const recordsByName = new Map(importedRecords.map((record) => [record.name, record]));

        console.log(`[Admin Names] POST mode=${mode} received=${received} unique=${unique.length} dupsInPayload=${duplicatesInPayload} invalid=${invalid}`);

        if (unique.length === 0) {
            return NextResponse.json({
                success: true,
                message: 'No valid names to insert',
                stats: { received, uniqueInPayload: 0, inserted: 0, skippedDuplicate: 0, duplicatesInPayload, invalid }
            });
        }

        // Insert first: a failed import must not empty the entire catalog.
        if (mode === 'replace') {
            const previous = await readCatalog(supabase);
            const incoming = new Set(unique);
            const removed = previous.filter(row => row.publication_status === 'published' && !incoming.has(row.name));
            const existing = new Map(previous.map(row => [row.name, row]));
            const insertData = unique.filter(name => {
                const old = existing.get(name);
                if (!old) return true;
                if (old.publication_status === 'hidden' && old.publication_reason !== REMOVED_BY_IMPORT) return false;
                const record = recordsByName.get(name);
                // Replacing the list with plain text must not erase editorial reviews.
                return Boolean(record?.pronunciation || record?.meaning);
            }).map((name) => {
                const record = recordsByName.get(name);
                return {
                    name,
                    gender: record?.gender ?? 'neutral',
                    pronunciation: record?.pronunciation ?? null,
                    pronunciation_draft: record?.pronunciation ?? null,
                    pronunciation_status: 'pending',
                    pronunciation_source: record?.pronunciation ? 'manual-import-pending-evidence' : null,
                    meaning: record?.meaning ?? null,
                    meaning_draft: record?.meaning ?? null,
                    meaning_status: 'pending',
                    meaning_source: record?.meaning ? 'manual-import-pending-evidence' : null,
                };
            });
            for (let i = 0; i < insertData.length; i += INSERT_BATCH_SIZE) {
                const chunk = insertData.slice(i, i + INSERT_BATCH_SIZE);
                const { error: insertError } = await supabase
                    .from('auspicious_names')
                    .upsert(chunk, { onConflict: 'name' });

                if (insertError) {
                    console.error('Insert error:', insertError);
                    throw insertError;
                }
            }

            const withdrawn: string[] = [];
            const restored = await restoreImportedNames(supabase, previous
                .filter(row => row.publication_reason === REMOVED_BY_IMPORT && incoming.has(row.name))
                .map(row => row.name));
            try {
                for (let i = 0; i < removed.length; i += FILTER_BATCH_SIZE) {
                    const chunk = removed.slice(i, i + FILTER_BATCH_SIZE);
                    const { data, error } = await supabase.from('auspicious_names')
                        .update({
                            publication_status: 'hidden',
                            publication_reason: REMOVED_BY_IMPORT,
                            publication_reviewed_at: new Date().toISOString(),
                        })
                        .eq('publication_status', 'published')
                        .in('id', chunk.map(row => row.id)).select('name');
                    if (error) throw error;
                    for (const row of data ?? []) withdrawn.push(row.name);
                }
            } finally {
                if (withdrawn.length) {
                    expireNameVisibility();
                    await revalidateNameTableArticles(supabase, withdrawn);
                }
            }

            const retained = unique.filter(name => existing.get(name)?.publication_status === 'published').length;
            const inserted = unique.filter(name => !existing.has(name)).length + restored;
            return NextResponse.json({
                success: true,
                message: `Replace complete: added ${inserted}, retained ${retained}, withdrawn ${withdrawn.length}`,
                stats: { received, uniqueInPayload: unique.length, inserted, retained, withdrawn: withdrawn.length, skippedDuplicate: unique.length - inserted, duplicatesInPayload, invalid }
            });
        }

        // ─── Append mode (default): insert only new names, skip duplicates ───
        let inserted = 0;
        let skippedDuplicate = 0;

        const insertData = unique.map((name) => ({
            name,
            gender: recordsByName.get(name)?.gender ?? 'neutral',
            pronunciation_status: 'pending',
        }));

        const recordsWithDetails = unique
            .map((name) => recordsByName.get(name))
            .filter((record): record is MeaningImportRecord => Boolean(record?.meaning || record?.pronunciation));
        if (recordsWithDetails.length > 0) {
            const detailRows = recordsWithDetails.map((record) => ({
                name: record.name,
                gender: record.gender ?? 'neutral',
                ...(record.pronunciation ? {
                    pronunciation: record.pronunciation,
                    pronunciation_draft: record.pronunciation,
                    pronunciation_status: 'pending',
                    pronunciation_source: 'manual-import-pending-evidence',
                } : {}),
                ...(record.meaning ? {
                    meaning: record.meaning,
                    meaning_draft: record.meaning,
                    meaning_status: 'pending',
                    meaning_source: 'manual-import-pending-evidence',
                } : {}),
            }));
            const { error: detailUpsertError } = await supabase
                .from('auspicious_names')
                .upsert(detailRows, { onConflict: 'name' });
            if (detailUpsertError) throw detailUpsertError;
        }

        for (let i = 0; i < insertData.length; i += INSERT_BATCH_SIZE) {
            const chunk = insertData
                .slice(i, i + INSERT_BATCH_SIZE)
                .filter((record) => {
                    const imported = recordsByName.get(record.name);
                    return !imported?.meaning && !imported?.pronunciation;
                });
            if (chunk.length === 0) continue;

            // Use upsert with ignoreDuplicates to skip existing names (UNIQUE constraint on `name`)
            const { data: upsertData, error: upsertError } = await supabase
                .from('auspicious_names')
                .upsert(chunk, { onConflict: 'name', ignoreDuplicates: true })
                .select('name');

            if (upsertError) {
                console.error('Upsert error:', upsertError);
                throw upsertError;
            }

            const insertedCount = upsertData?.length ?? 0;
            inserted += insertedCount;
            skippedDuplicate += chunk.length - insertedCount;
        }

        if (skippedDuplicate || recordsWithDetails.length) {
            const restored = await restoreImportedNames(supabase, unique);
            inserted += restored;
            skippedDuplicate = Math.max(0, skippedDuplicate - restored);
        }
        console.log(`[Admin Names] Append done: inserted=${inserted} skipped=${skippedDuplicate}`);

        return NextResponse.json({
            success: true,
            message: `Append complete: inserted ${inserted}, skipped ${skippedDuplicate} duplicates`,
            stats: { received, uniqueInPayload: unique.length, inserted, skippedDuplicate, duplicatesInPayload, invalid }
        });

    } catch (error: any) {
        console.error('Save error:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
