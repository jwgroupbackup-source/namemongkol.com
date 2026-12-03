import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { createClient } from '@supabase/supabase-js';
import { reportResponse } from '@/lib/comparisonReportServer';
import { commerceService, completeVerifiedTopup, createTopupOrder } from '@/lib/commerceServer';
import { pricingTierSchema } from '@/lib/commerce';
import { parseVerifiedSlip, slipConditions, slipVerificationEndpoint } from '@/lib/slipVerification';

function reportFailure(status: number, message: string) {
    return reportResponse({ success: false, message, error: message }, status);
}

export async function POST(request: Request) {
    try {
        const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
        if (!token) return reportFailure(401, 'กรุณาเข้าสู่ระบบก่อนเติมเครดิต');
        const userClient = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
        const { data: { user }, error: authError } = await userClient.auth.getUser(token);
        if (authError || !user || user.is_anonymous) return reportFailure(401, 'กรุณาเข้าสู่ระบบอีกครั้ง');
        const form = await request.formData();
        const file = form.get('image') ?? form.get('file');
        if (!(file instanceof Blob) || file.size === 0 || file.size > 8 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'].includes(file.type)) return reportFailure(400, 'กรุณาเลือกแพ็กเกจและอัปโหลดสลิปรูปภาพขนาดไม่เกิน 8 MB');
        const legacy = !form.has('order_id');
        let rawOrderId = form.get('order_id');
        if (legacy) {
            const packageId = pricingTierSchema.shape.id.safeParse(form.get('tier_id'));
            if (!packageId.success) return reportFailure(400, 'กรุณาเลือกแพ็กเกจก่อนแจ้งโอน');
            // Older forms have no order ID. Resolve the package on the server;
            // browser payment_amount/credit_amount are never used for fulfillment.
            rawOrderId = (await createTopupOrder(user.id, packageId.data, 'slip2go')).id;
        }
        const orderId = z.uuid().safeParse(rawOrderId);
        if (!orderId.success) return reportFailure(400, 'รายการชำระเงินไม่ถูกต้อง');
        const service = commerceService();
        const { data: order, error } = await service.from('topup_orders').select('id,user_id,amount_satang,package_id,gateway,created_at,expires_at').eq('id', orderId.data).eq('user_id', user.id).maybeSingle();
        if (error) return reportFailure(503, 'ไม่สามารถตรวจสอบรายการชำระเงินได้');
        if (!order || order.gateway !== 'slip2go') return reportFailure(404, 'ไม่พบรายการชำระเงิน');
        const { data: previous, error: previousError } = await service.from('payment_history').select('id,credits').eq('order_id', order.id).eq('user_id', user.id).eq('status', 'completed').maybeSingle();
        if (previousError) return reportFailure(503, 'ไม่สามารถตรวจสอบรายการเดิมได้');
        if (previous) return reportResponse({ success: true, data: { creditAmount: previous.credits, tierId: order.package_id, alreadyProcessed: true } });
        if (new Date(order.expires_at).getTime() <= Date.now()) return reportFailure(409, 'รายการชำระเงินหมดอายุ กรุณาเลือกแพ็กเกจอีกครั้ง');
        const { data: settings, error: settingsError } = await service.from('app_settings').select('key,value').in('key', ['promptpay_number', 'promptpay_id', 'promptpay', 'promptpay_phone', 'promptpay_account']);
        if (settingsError) return reportFailure(503, 'ไม่สามารถตรวจสอบบัญชีรับเงินได้');
        const values = new Map((settings ?? []).map(row => [row.key, row.value]));
        const promptpay = ['promptpay_number', 'promptpay_id', 'promptpay', 'promptpay_phone', 'promptpay_account'].map(key => values.get(key)).find(Boolean) ?? '';
        const conditions = slipConditions(promptpay, order.amount_satang);
        const secret = process.env.SLIP2GO_SECRET_KEY;
        if (!secret) return reportFailure(503, 'ระบบตรวจสลิปยังไม่พร้อม กรุณาลองใหม่ภายหลัง');
        const body = new FormData();
        body.append('file', file, 'slip.jpg');
        const earliestTransfer = legacy ? Date.now() - 24 * 60 * 60_000 : new Date(order.created_at).getTime() - 5 * 60_000;
        body.append('payload', JSON.stringify({ ...conditions, checkDate: { type: 'gte', date: new Date(earliestTransfer).toISOString() } }));
        const response = await fetch(slipVerificationEndpoint(process.env.SLIP2GO_ENDPOINT), {
            method: 'POST', headers: { Authorization: `Bearer ${secret}`, Accept: 'application/json' }, body,
            signal: AbortSignal.timeout(20_000),
        });
        if (!response.ok) return reportFailure(502, 'ระบบธนาคารยังตรวจสอบสลิปไม่ได้ กรุณาลองรายการเดิมอีกครั้ง');
        const verified = parseVerifiedSlip(await response.json(), order.amount_satang);
        const fileHash = createHash('sha256').update(Buffer.from(await file.arrayBuffer())).digest('hex');
        const result = await completeVerifiedTopup({
            userId: user.id, orderId: order.id, reference: verified.reference,
            amountSatang: verified.amountSatang, gateway: 'slip2go',
            isTest: process.env.VERCEL_ENV === 'preview' || process.env.NODE_ENV !== 'production' || ['localhost','127.0.0.1','[::1]'].includes(new URL(request.url).hostname),
            slip: { trans_id: randomUUID(), file_hash: fileHash, slip_ref: verified.reference, sender_name: verified.senderName },
        });
        return reportResponse({ success: true, data: { creditAmount: result.credits, tierId: order.package_id, alreadyProcessed: result.already_processed } });
    } catch (error) {
        console.error('[verify-slip]', error instanceof Error ? error.message : 'verification failed');
        return reportFailure(400, error instanceof Error ? error.message : 'ตรวจสอบไม่สำเร็จ กรุณาลองรายการเดิมอีกครั้ง');
    }
}
