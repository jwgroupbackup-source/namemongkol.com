import { z } from 'zod';
import { commerceService } from '@/lib/commerceServer';
import { draftTokenHash } from '@/lib/premiumAnalysisServer';
import { reportAuth, reportResponse, reportFailure } from '@/lib/comparisonReportServer';
import type { PremiumResult } from '@/utils/premiumAnalysisUtils';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { id } = await params;
        if (!z.uuid().safeParse(id).success) return reportFailure(404, 'ไม่พบชุดชื่อ');
        const { user } = await reportAuth();
        const { data: draft, error } = await commerceService().from('premium_analysis_drafts').select('*').eq('id', id).maybeSingle();
        if (error) return reportFailure(503, 'ไม่สามารถเปิดชุดชื่อได้');
        const token = request.headers.get('x-draft-token');
        const owned = Boolean(user && draft?.user_id === user.id && draft.unlocked_at);
        if (!draft || (!owned && (!token || token.length !== 64 || draft.token_hash !== draftTokenHash(token))) || (draft.user_id && draft.user_id !== user?.id)) return reportFailure(404, 'ไม่พบชุดชื่อ');
        const retention = user && owned ? await commerceService().from('user_profiles').select('tier').eq('id', user.id).single() : null;
        if (owned && new Date(draft.unlocked_at).getTime() < Date.now() - (retention?.data?.tier === 'vvip' ? 90 : 30) * 86_400_000) return reportFailure(410, 'ชุดชื่อนี้พ้นระยะเก็บประวัติแล้ว');
        if (!owned && new Date(draft.expires_at).getTime() <= Date.now()) return reportFailure(410, 'ตัวอย่างหมดอายุแล้ว กรุณาดูตัวอย่างใหม่');
        const results = draft.snapshot as PremiumResult[];
        return reportResponse({ success: true, draftId: id, input: draft.input, preview: results.slice(0, 3), total: results.length, cost: 30, expiresAt: draft.expires_at, day: draft.input.astDay, ...(owned ? { results, unlocked: true } : {}) });
    } catch { return reportFailure(503, 'ไม่สามารถเปิดชุดชื่อได้ กรุณาลองใหม่'); }
}
