import { usesWorkerCredits } from '@/lib/cloudflareAccess';
import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { reportAuth, reportFailure, reportResponse } from './comparisonReportServer';
import { commerceService } from './commerceServer';
import { creditServiceKey } from './creditServiceKey';
import { buildPremiumNameCatalog } from './premiumNameCatalog';
import { fetchPublicPremiumNameDetails } from './premiumNameDetails';
import { calculateEffectiveCredits } from '@/utils/credits';
import { generatePremiumNames, getAstrologicalDay } from '@/utils/premiumAnalysisUtils';
import { LEGACY_PREMIUM_COST, LEGACY_PREMIUM_FLOW, premiumAnalysisRequestSchema } from './premiumAnalysisRequest';
import { z } from 'zod';

const unavailable = () => reportFailure(503, 'ยังยืนยันรายการไม่ได้ กรุณาลองรายการเดิมอีกครั้งเพื่อตรวจสอบผล ระบบจะไม่หักเครดิตซ้ำ');
const selection = 'id,user_id,input,snapshot,unlocked_at,context';

// Read the dedicated Worker binding only after authentication. Other preview
// routes must continue to use their anonymous or session-scoped clients.
async function premiumAnalysisService() {
    if (!usesWorkerCredits()) return commerceService();
    const key = await creditServiceKey();
    if (!key) throw new Error('Premium service unavailable');
    return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
}

export async function runPremiumAnalysis(request: Request) {
    try {
        const { user } = await reportAuth();
        if (!user || user.is_anonymous) return reportFailure(401, 'กรุณาเข้าสู่ระบบ');
        const preview = usesWorkerCredits();
        if (preview && request.headers.get('x-nm-account') !== user.id) {
            return reportFailure(409, 'บัญชีที่เข้าสู่ระบบเปลี่ยนไป กรุณาตรวจสอบบัญชีแล้วยืนยันอีกครั้ง');
        }
        if (preview && (request.headers.get('x-nm-confirmed-cost') !== String(LEGACY_PREMIUM_COST)
            || !/^\d+$/.test(request.headers.get('x-nm-expected-balance') ?? ''))) {
            return reportFailure(400, 'กรุณาโหลดหน้าใหม่และยืนยันจำนวนเครดิตก่อนทำรายการ');
        }
        let body: unknown;
        try {
            const raw = await request.text();
            if (raw.length > 250_000) return reportFailure(413, 'ข้อมูลคำขอมีขนาดใหญ่เกินไป');
            body = JSON.parse(raw);
        } catch { return reportFailure(400, 'ข้อมูลคำขอไม่ถูกต้อง'); }
        const parsed = premiumAnalysisRequestSchema.safeParse(body);
        if (!parsed.success) return reportFailure(400, 'กรุณาตรวจสอบนามสกุล วันเกิด เวลาเกิด และรายการวิเคราะห์');
        const { requestId, input } = parsed.data;
        const inputHash = createHash('sha256').update(JSON.stringify(input)).digest('hex');
        const service = await premiumAnalysisService();
        const { data: previous, error: previousError } = await service.from('premium_analysis_drafts')
            .select(selection).eq('id', requestId).eq('user_id', user.id).maybeSingle();
        if (previousError) return unavailable();
        if (previous && (previous.context?.flow !== LEGACY_PREMIUM_FLOW || previous.context?.input_hash !== inputHash)) {
            return reportFailure(409, 'เลขรายการนี้ใช้กับข้อมูลอื่นแล้ว กรุณาเริ่มรายการใหม่');
        }
        const { data: profile, error: profileError } = await service.from('user_profiles')
            .select('credits,welcome_credits,welcome_credits_granted_at,tier').eq('id', user.id).maybeSingle();
        if (profileError || !profile) return unavailable();
        if (previous?.unlocked_at) {
            return reportResponse({ success: true, requestId, input: previous.input, results: previous.snapshot,
                remainingCredits: calculateEffectiveCredits(profile), alreadyCompleted: true });
        }
        if (profile.tier !== 'vvip') return reportFailure(403, 'บริการนี้สำหรับสมาชิก VVIP');
        const balance = calculateEffectiveCredits(profile);
        if (balance < LEGACY_PREMIUM_COST) return reportFailure(402, 'เครดิตไม่เพียงพอ ไม่มีการหักเครดิต');
        if (preview && request.headers.get('x-nm-expected-balance') !== String(balance)) {
            return reportFailure(409, 'ยอดเครดิตเปลี่ยนไป กรุณาตรวจสอบยอดและยืนยันใหม่ ยังไม่มีการหักเครดิต');
        }

        // Civil-date construction preserves the browser's original weekday rule,
        // independently of the server's timezone, including births before 06:00.
        const [year, month, day] = input.birthDate.split('-').map(Number);
        const astDay = getAstrologicalDay(new Date(year, month - 1, day, 12), input.birthTime);
        const catalog = buildPremiumNameCatalog(await fetchPublicPremiumNameDetails());
        const results = generatePremiumNames(input.surname, astDay, input.focus, 20, input.excludedNames, catalog);
        if (!results.length) return reportFailure(422, 'ยังไม่พบชื่อที่ตรงเงื่อนไข ไม่มีการหักเครดิต กรุณาปรับเงื่อนไข');
        const { data, error } = await service.rpc('complete_legacy_premium_analysis', {
            p_user_id: user.id, p_request_id: requestId, p_input_hash: inputHash,
            p_input: { ...input, astDay }, p_snapshot: results,
        });
        if (error || !data) return unavailable();
        if (data.status === 'membership_required') return reportFailure(403, 'บริการนี้สำหรับสมาชิก VVIP');
        if (data.status === 'insufficient_credits') return reportFailure(402, 'เครดิตไม่เพียงพอ ไม่มีการหักเครดิต');
        if (data.status === 'conflict' || data.status === 'not_found') return reportFailure(409, 'เลขรายการไม่ตรงกับข้อมูลวิเคราะห์');
        if (!['completed', 'already_completed'].includes(data.status)) return unavailable();
        return reportResponse({ success: true, requestId, input: data.input, results: data.results,
            remainingCredits: data.remaining_credits, alreadyCompleted: data.status === 'already_completed' });
    } catch { return unavailable(); }
}

// Reading a saved result never invokes generation or any debit RPC.
export async function recoverPremiumAnalysis(request: Request) {
    try {
        const { user } = await reportAuth();
        if (!user || user.is_anonymous) return reportFailure(401, 'กรุณาเข้าสู่ระบบ');
        const id = z.uuid().safeParse(new URL(request.url).searchParams.get('requestId'));
        if (!id.success) return reportFailure(400, 'เลขรายการไม่ถูกต้อง');
        const service = await premiumAnalysisService();
        const { data, error } = await service.from('premium_analysis_drafts').select(selection)
            .eq('id', id.data).eq('user_id', user.id).maybeSingle();
        if (error) return unavailable();
        if (!data?.unlocked_at || data.context?.flow !== LEGACY_PREMIUM_FLOW) return reportFailure(404, 'ยังไม่พบผลที่ยืนยันสำเร็จ');
        const { data: profile, error: profileError } = await service.from('user_profiles')
            .select('credits,welcome_credits,welcome_credits_granted_at').eq('id', user.id).maybeSingle();
        if (profileError || !profile) return unavailable();
        return reportResponse({ success: true, requestId: id.data, input: data.input, results: data.snapshot,
            remainingCredits: calculateEffectiveCredits(profile), alreadyCompleted: true });
    } catch { return unavailable(); }
}
