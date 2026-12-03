import { z } from 'zod';
import { reportAuth, reportResponse, reportFailure } from '@/lib/comparisonReportServer';
import { commerceService } from '@/lib/commerceServer';
import { draftTokenHash } from '@/lib/premiumAnalysisServer';

export async function POST(request: Request) {
    try {
        const { user } = await reportAuth();
        if (!user || user.is_anonymous) return reportFailure(401, 'กรุณาเข้าสู่ระบบก่อนเปิดชุดเต็ม');
        const parsed = z.object({ draftId: z.uuid(), token: z.string().regex(/^[0-9a-f]{64}$/), requestId: z.uuid() }).safeParse(await request.json());
        if (!parsed.success) return reportFailure(400, 'กรุณาดูตัวอย่างก่อนเปิดชุดเต็ม');
        const { data, error } = await commerceService().rpc('unlock_premium_analysis', {
            p_user_id: user.id, p_draft_id: parsed.data.draftId, p_token_hash: draftTokenHash(parsed.data.token), p_request_id: parsed.data.requestId,
        });
        if (error || !data) return reportFailure(503, 'ยังเปิดผลไม่ได้ กรุณาลองชุดเดิมอีกครั้ง ระบบจะไม่หักเครดิตซ้ำ');
        const messages: Record<string, [number, string]> = {
            not_found: [404, 'ไม่พบชุดชื่อของบัญชีนี้'], expired: [410, 'ตัวอย่างหมดอายุแล้ว กรุณาดูตัวอย่างใหม่'],
            membership_required: [403, 'แพ็ก 249 หรือ 599 บาทเปิดบริการนี้ได้'], insufficient_credits: [402, 'เครดิตไม่เพียงพอ'],
            too_few_results: [409, 'รายชื่อทั้งหมดเปิดให้ดูแล้ว ไม่ต้องใช้เครดิต'],
        };
        const failure = messages[data.status];
        if (failure) return reportResponse({ success: false, status: data.status, error: failure[1], remainingCredits: data.remaining_credits }, failure[0]);
        if (!['unlocked', 'already_unlocked'].includes(data.status)) return reportFailure(503, 'ไม่สามารถตรวจสอบผลได้');
        return reportResponse({ success: true, status: data.status, results: data.results, remainingCredits: data.remaining_credits });
    } catch { return reportFailure(400, 'ข้อมูลไม่ถูกต้อง กรุณาลองใหม่'); }
}
