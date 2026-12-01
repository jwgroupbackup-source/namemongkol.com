import { supabase } from '@/utils/supabase';

export interface SaveAnalysisParams {
    name: string;
    surname: string;
    day: string;
    nameScore: number;
    surnameScore: number;
    totalScore: number;
    catalogName?: string;
}

type SaveAnalysisResponse =
    | { status: 'skipped'; message: string }
    | { status: 'success'; data: unknown[] | null };

const pendingSaves = new Map<string, Promise<SaveAnalysisResponse>>();
const normalizeName = (value: string) => value.normalize('NFC').replace(/[\s\u200B\u200C\u200D\uFEFF]+/g, '');

async function persistAnalysisResult(params: SaveAnalysisParams): Promise<SaveAnalysisResponse> {
    // Catalog membership is checked by name, regardless of surname or birth day.
    const catalogResults = await Promise.all([
        supabase.from('auspicious_names').select('id').eq('name', params.name).limit(1).maybeSingle(),
        supabase.from('premium_names').select('id').eq('name', params.name).limit(1).maybeSingle(),
    ]);

    if (catalogResults.some(result => result.data)) {
        return { status: 'skipped', message: 'Name already exists in the catalog' };
    }
    const catalogError = catalogResults.find(result => result.error)?.error;
    if (catalogError) throw catalogError;

    // A bounded existence check also works when legacy duplicates already exist.
    const { data: existing, error: lookupError } = await supabase
        .from('analysis_results')
        .select('id')
        .eq('name', params.name)
        .eq('surname', params.surname)
        .limit(1)
        .maybeSingle();

    if (lookupError) throw lookupError;
    if (existing) {
        return { status: 'skipped', message: 'Analysis already exists' };
    }

    const { data, error } = await supabase
        .from('analysis_results')
        .insert([
            {
                name: params.name,
                surname: params.surname,
                day: params.day,
                name_score: params.nameScore,
                surname_score: params.surnameScore,
                total_score: params.totalScore
            }
        ])
        .select();

    if (error) {
        console.error('Error saving analysis:', error);
        throw error;
    }

    return { status: 'success', data };
}

export const saveAnalysisResult = async (params: SaveAnalysisParams): Promise<SaveAnalysisResponse> => {
    const normalized = { ...params, name: normalizeName(params.name), surname: normalizeName(params.surname) };
    if (!normalized.name) return { status: 'skipped', message: 'Name is empty' };
    if (params.catalogName && normalized.name === normalizeName(params.catalogName)) {
        return { status: 'skipped', message: 'Name selected from the catalog' };
    }

    // Share concurrent saves from repeated clicks within the same page.
    const key = JSON.stringify([normalized.name, normalized.surname]);
    const pending = pendingSaves.get(key);
    if (pending) return pending;

    const save = persistAnalysisResult(normalized);
    pendingSaves.set(key, save);
    try {
        return await save;
    } finally {
        pendingSaves.delete(key);
    }
};
