import { adminCommerceAuth, commerceDates, commerceMetricsSchema } from '@/lib/adminCommerce';
import { reportFailure, reportResponse } from '@/lib/comparisonReportServer';
export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const auth = await adminCommerceAuth();
        if (!auth.ok) return reportFailure(auth.status, auth.error);
        const dates = commerceDates(new URLSearchParams())!;
        const { data, error } = await auth.service.rpc('admin_commerce_metrics', { p_from: dates.from, p_to: dates.to });
        const parsed = commerceMetricsSchema.safeParse(data);
        if (error || !parsed.success) return reportFailure(503, 'ยังโหลดภาพรวมไม่ได้ กรุณาลองใหม่');
        return reportResponse({ success: true, stats: parsed.data.stats });
    } catch { return reportFailure(503, 'ยังโหลดภาพรวมไม่ได้'); }
}
