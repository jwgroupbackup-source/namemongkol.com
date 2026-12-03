import { z } from 'zod';
import { adminCommerceAuth } from '@/lib/adminCommerce';
import { reportFailure, reportResponse } from '@/lib/comparisonReportServer';

export async function PATCH(request: Request) {
    try {
        const auth = await adminCommerceAuth();
        if (!auth.ok) return reportFailure(auth.status, auth.error);
        const input = z.object({ id: z.uuid(), gatewayFeeSatang: z.number().int().min(0).max(100_000_000), serviceCostSatang: z.number().int().min(0).max(100_000_000) }).safeParse(await request.json());
        if (!input.success) return reportFailure(400, 'ต้นทุนต้องเป็นจำนวนเงินตั้งแต่ 0 ขึ้นไป');
        const { data, error } = await auth.service.from('payment_history').update({ gateway_fee_satang: input.data.gatewayFeeSatang, service_cost_satang: input.data.serviceCostSatang }).eq('id', input.data.id).eq('status', 'completed').select('id').maybeSingle();
        if (error) return reportFailure(503, 'บันทึกต้นทุนไม่สำเร็จ');
        if (!data) return reportFailure(404, 'ไม่พบรายการชำระเงิน');
        return reportResponse({ success: true });
    } catch { return reportFailure(400, 'ข้อมูลไม่ถูกต้อง'); }
}
