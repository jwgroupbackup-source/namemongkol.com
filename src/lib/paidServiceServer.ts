import { createHash } from 'node:crypto';
import { z } from 'zod';
import { reportAuth, reportFailure, reportResponse } from './comparisonReportServer';
import { commerceService } from './commerceServer';
import { calculateEffectiveCredits } from '@/utils/credits';

export async function withPaidService(request: Request, serviceKey: 'aura' | 'palm', generate: (request: Request) => Promise<Response>) {
    try {
        const { user } = await reportAuth();
        if (!user || user.is_anonymous) return reportFailure(401, 'กรุณาเข้าสู่ระบบก่อนใช้บริการ');
        const body = await request.clone().json() as Record<string, unknown>;
        const requestId = z.uuid().safeParse(body.requestId);
        if (!requestId.success) return reportFailure(400, 'กรุณารีเฟรชหน้าเพื่อเริ่มรายการใหม่');
        const source = serviceKey === 'aura' ? { name: body.name, purpose: body.purpose, gender: body.gender } : { imageBase64: body.imageBase64 };
        const inputHash = createHash('sha256').update(JSON.stringify(source)).digest('hex');
        const service = commerceService();
        const { data: previous, error: historyError } = await service.from('paid_service_results').select('service_key,input_hash,result').eq('user_id', user.id).eq('request_id', requestId.data).maybeSingle();
        if (historyError) return reportFailure(503, 'ระบบบันทึกผลยังไม่พร้อม ไม่มีการหักเครดิต');
        if (previous) {
            if (previous.service_key !== serviceKey || previous.input_hash !== inputHash) return reportFailure(409, 'รายการเดิมใช้ข้อมูลต่างกัน กรุณาเริ่มใหม่');
            return reportResponse(previous.result);
        }
        const { data: profile, error: profileError } = await service.from('user_profiles').select('credits,welcome_credits,welcome_credits_granted_at').eq('id', user.id).maybeSingle();
        if (profileError || !profile) return reportFailure(503, 'ยังตรวจสอบเครดิตไม่ได้');
        const cost = serviceKey === 'aura' ? 10 : 20;
        if (calculateEffectiveCredits(profile) < cost) return reportFailure(402, 'เครดิตไม่เพียงพอ');
        const generated = await generate(request);
        if (!generated.ok) return generated;
        const result = await generated.json();
        if (serviceKey === 'palm' && result.isValidHand === false) return reportResponse(result);
        const { data, error } = await service.rpc('complete_paid_service', { p_user_id: user.id, p_request_id: requestId.data, p_service_key: serviceKey, p_input_hash: inputHash, p_result: result });
        if (error || !data) return reportFailure(503, 'ยังยืนยันรายการไม่ได้ กรุณาลองข้อมูลเดิมอีกครั้ง ระบบจะไม่หักซ้ำ');
        if (data.status === 'insufficient_credits') return reportFailure(402, 'เครดิตไม่เพียงพอ ไม่มีการเปิดผลหรือหักเครดิตเพิ่ม');
        return reportResponse({ ...data.result, remainingCredits: data.remaining_credits });
    } catch { return reportFailure(503, 'ยังวิเคราะห์ไม่สำเร็จ กรุณาลองข้อมูลเดิมอีกครั้ง'); }
}
