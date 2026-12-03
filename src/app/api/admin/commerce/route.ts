import { adminCommerceAuth, commerceDates, commerceMetricsSchema } from '@/lib/adminCommerce';
import { reportFailure, reportResponse } from '@/lib/comparisonReportServer';

export async function GET(request: Request) {
    try {
        const auth = await adminCommerceAuth();
        if (!auth.ok) return reportFailure(auth.status, auth.error);
        const dates = commerceDates(new URL(request.url).searchParams);
        if (!dates) return reportFailure(400, 'เลือกช่วงวันที่ไม่เกิน 91 วันและไม่เกินวันนี้');
        const { data, error } = await auth.service.rpc('admin_commerce_metrics', { p_from: dates.from, p_to: dates.to });
        const parsed = commerceMetricsSchema.safeParse(data);
        if (error || !parsed.success) return reportFailure(503, 'ยังโหลดสถิติการขายไม่ได้ กรุณาตรวจสอบ migration และลองใหม่');
        return reportResponse({ success: true, dates, ...parsed.data });
    } catch { return reportFailure(503, 'ยังโหลดสถิติการขายไม่ได้'); }
}
