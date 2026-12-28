import { usesWorkerCredits } from '@/lib/cloudflareAccess';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { reportAuth, reportFailure, reportResponse, reportService } from './comparisonReportServer';
import { commerceService } from './commerceServer';
import { calculateEffectiveCredits } from '@/utils/credits';
import { creditServiceKey } from './creditServiceKey';
import { paidAnalysisCosts, type PaidAnalysis } from './paidAnalysis';

async function savedAnalysisService() {
    if (!usesWorkerCredits()) return commerceService();
    const key = await creditServiceKey();
    const service = key && reportService(key);
    if (!service) throw new Error('Paid analysis unavailable');
    return service;
}

const invalidResult = () => reportFailure(502, 'AI ยังวิเคราะห์ไม่สำเร็จ ไม่มีการหักเครดิต กรุณาลองอีกครั้ง');
const changedBalance = () => reportFailure(409, 'ยอดเครดิตเปลี่ยนไป กรุณาตรวจสอบยอดแล้วยืนยันอีกครั้ง');

export async function withPaidService(request: Request, serviceKey: PaidAnalysis, generate: (request: Request) => Promise<Response>) {
    const preview = usesWorkerCredits();
    const phone = serviceKey === 'phone-ai';
    // The production phone page still owns its debit. Never charge both here and in the browser.
    if (phone && !preview) return generate(request);
    const started = Date.now();
    try {
        const { client, user } = await reportAuth();
        if (!user || user.is_anonymous) return reportFailure(401, 'กรุณาเข้าสู่ระบบก่อนใช้บริการ');
        const cost = paidAnalysisCosts[serviceKey];
        const expectedBalance = request.headers.get('x-nm-expected-balance');
        if (preview && request.headers.get('x-nm-account') !== user.id) {
            return reportFailure(409, 'บัญชีที่เข้าสู่ระบบเปลี่ยนไป กรุณาตรวจสอบบัญชีแล้วยืนยันอีกครั้ง');
        }
        if (preview && (request.headers.get('x-nm-confirmed-cost') !== String(cost) || !/^\d+$/.test(expectedBalance ?? ''))) {
            return reportFailure(400, 'กรุณาโหลดหน้าใหม่และยืนยันจำนวนเครดิตก่อนทำรายการ');
        }
        const body = await request.clone().json().catch(() => null) as Record<string, unknown> | null;
        if (!body || typeof body !== 'object' || Array.isArray(body)) return reportFailure(400, 'ข้อมูลคำขอไม่ถูกต้อง');
        if (!phone && !z.uuid().safeParse(body.requestId).success) return reportFailure(400, 'กรุณารีเฟรชหน้าเพื่อเริ่มรายการใหม่');
        const service = phone ? client : await savedAnalysisService();
        let inputHash = '';
        if (!phone) {
            const source = serviceKey === 'aura' ? { name: body.name, purpose: body.purpose, gender: body.gender } : { imageBase64: body.imageBase64 };
            inputHash = createHash('sha256').update(JSON.stringify(source)).digest('hex');
            const { data: previous, error: historyError } = await service.from('paid_service_results').select('service_key,input_hash,result').eq('user_id', user.id).eq('request_id', body.requestId).maybeSingle();
            if (historyError) return reportFailure(503, 'ระบบบันทึกผลยังไม่พร้อม ไม่มีการหักเครดิต');
            if (previous) {
                if (previous.service_key !== serviceKey || previous.input_hash !== inputHash) return reportFailure(409, 'รายการเดิมใช้ข้อมูลต่างกัน กรุณาเริ่มใหม่');
                return reportResponse(previous.result);
            }
        }
        const checkBalance = async () => {
            const { data: profile, error } = await service.from('user_profiles').select('credits,welcome_credits,welcome_credits_granted_at').eq('id', user.id).maybeSingle();
            if (error || !profile) return reportFailure(503, 'ยังตรวจสอบเครดิตไม่ได้');
            const balance = calculateEffectiveCredits(profile);
            if (balance < cost) return reportFailure(402, 'เครดิตไม่เพียงพอ');
            if (preview && String(balance) !== expectedBalance) return changedBalance();
        };
        const blocked = await checkBalance();
        if (blocked) return blocked;
        const generated = await generate(request);
        if (preview && generated.status >= 500) return invalidResult();
        if (!generated.ok) return generated;
        const result = await generated.json().catch(() => null);
        if (!result || result.error || result.success === false) return invalidResult();
        if (serviceKey === 'palm' && result.isValidHand === false) return preview
            ? reportFailure(422, 'อ่านเส้นลายมือจากภาพนี้ไม่ได้ กรุณาถ่ายภาพใหม่ให้ชัดเจน ไม่มีการหักเครดิต')
            : reportResponse(result);
        if (preview) {
            if (serviceKey === 'aura' && (!result.success || !result.data?.archetype || result.data.imageSource !== 'generated' || !result.data.imageUrl)) return invalidResult();
            if (serviceKey === 'palm' && (!result.scores || !result.line_analysis || !result.summary?.trim())) return invalidResult();
            if (phone && (!result.success || !result.analysis?.verdict)) return invalidResult();
            // AI may take long enough for the balance to change or the browser to time out.
            const changed = await checkBalance();
            if (changed) return changed;
            if (request.signal.aborted || Date.now() - started >= (phone ? 45_000 : 90_000)) return invalidResult();
        }
        if (phone) {
            // complete_paid_service currently accepts only aura and palm. The regular
            // member RPC checks auth.uid() and the available balance under a row lock.
            const { error } = await client.rpc('deduct_credits', { amount: cost });
            if (error?.message === 'Insufficient credits') return reportFailure(402, 'เครดิตไม่เพียงพอ ไม่มีการหักเครดิต');
            if (error) return reportFailure(503, 'ยังยืนยันการหักเครดิตไม่ได้ กรุณาตรวจสอบยอดเครดิตก่อนทำรายการใหม่');
            return reportResponse({ ...result, charged: cost });
        }
        const { data, error } = await service.rpc('complete_paid_service', { p_user_id: user.id, p_request_id: body.requestId, p_service_key: serviceKey, p_input_hash: inputHash, p_result: result });
        if (error || !data) return reportFailure(503, 'ยังยืนยันรายการไม่ได้ กรุณาลองข้อมูลเดิมอีกครั้ง ระบบจะไม่หักซ้ำ');
        if (data.status === 'insufficient_credits') return reportFailure(402, 'เครดิตไม่เพียงพอ ไม่มีการเปิดผลหรือหักเครดิตเพิ่ม');
        if (!['completed', 'already_completed'].includes(data.status) || !data.result) return reportFailure(503, 'ยังยืนยันรายการไม่ได้ กรุณาตรวจสอบรายการเดิมอีกครั้ง');
        return reportResponse({ ...data.result, remainingCredits: data.remaining_credits });
    } catch { return reportFailure(503, phone ? 'ยังยืนยันรายการไม่ได้ กรุณาตรวจสอบยอดเครดิตก่อนทำรายการใหม่' : 'ยังวิเคราะห์ไม่สำเร็จ กรุณาลองข้อมูลเดิมอีกครั้ง'); }
}
