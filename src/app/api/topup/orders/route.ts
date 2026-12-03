import { z } from 'zod';
import { reportAuth, reportFailure, reportResponse } from '@/lib/comparisonReportServer';
import { commerceContextSchema } from '@/lib/commerce';
import { createTopupOrder } from '@/lib/commerceServer';

export async function POST(request: Request) {
    try {
        const { user } = await reportAuth();
        if (!user || user.is_anonymous) return reportFailure(401, 'กรุณาเข้าสู่ระบบก่อนเติมเครดิต');
        const input = z.object({ packageId: z.string().max(100), context: commerceContextSchema.default({}) }).parse(await request.json());
        const order = await createTopupOrder(user.id, input.packageId, 'slip2go', input.context);
        return reportResponse({ success: true, order });
    } catch (error) {
        return reportFailure(error instanceof z.ZodError ? 400 : 503, error instanceof Error ? error.message : 'ไม่สามารถเตรียมรายการชำระเงินได้');
    }
}
