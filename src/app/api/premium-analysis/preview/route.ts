import { z } from 'zod';
import { premiumInputSchema, commerceContextSchema } from '@/lib/commerce';
import { reportAuth, reportResponse, reportFailure } from '@/lib/comparisonReportServer';
import { createPremiumPreview, previewRateAllowed } from '@/lib/premiumAnalysisServer';

export async function POST(request: Request) {
    if (!previewRateAllowed(request)) return reportFailure(429, 'ลองดูตัวอย่างหลายครั้งแล้ว กรุณารอหนึ่งนาทีก่อนลองใหม่');
    try {
        const raw = await request.text();
        if (raw.length > 30_000) return reportFailure(413, 'ข้อมูลยาวเกินไป');
        const parsed = z.object({ input: premiumInputSchema, context: commerceContextSchema.default({}) }).safeParse(JSON.parse(raw));
        if (!parsed.success) return reportFailure(400, parsed.error.issues[0]?.message ?? 'กรุณาตรวจสอบข้อมูล');
        const { user } = await reportAuth();
        const result = await createPremiumPreview(parsed.data.input, parsed.data.context, user?.id ?? null, process.env.NODE_ENV !== 'production' || process.env.VERCEL_ENV === 'preview' || ['localhost','127.0.0.1','[::1]'].includes(new URL(request.url).hostname));
        if (!result) return reportFailure(422, 'ยังไม่มีชื่อที่ตรงทุกเงื่อนไข ลองเปลี่ยนเป้าหมายหรือวันเกิดที่ใช้คัดชื่อ');
        return reportResponse({ success: true, ...result });
    } catch (error) {
        if (error instanceof SyntaxError) return reportFailure(400, 'ข้อมูลไม่ถูกต้อง');
        console.error('[premium-preview]', error instanceof Error ? error.message : 'unavailable');
        return reportFailure(503, 'ยังเตรียมตัวอย่างไม่ได้ กรุณาลองใหม่ ไม่มีการหักเครดิต');
    }
}
