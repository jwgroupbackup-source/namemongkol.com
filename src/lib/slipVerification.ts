import { z } from 'zod';

// HTTP 200 can also contain fraud, recipient and amount errors.
const verifiedSlipSchema = z.object({
    code: z.literal('200200'),
    data: z.object({
        transRef: z.string().trim().min(1).max(200), amount: z.coerce.number().positive().finite(),
        sender: z.object({ account: z.object({ name: z.string().optional() }).optional() }).optional(),
    }),
});
export function parseVerifiedSlip(value: unknown, expectedSatang?: number) {
    const parsed = verifiedSlipSchema.safeParse(value);
    if (!parsed.success) throw new Error('ตรวจสอบสลิปหรือบัญชีผู้รับไม่ผ่าน กรุณาตรวจสอบสลิปอีกครั้ง');
    const amountSatang = Math.round(parsed.data.data.amount * 100);
    if (!Number.isSafeInteger(amountSatang) || amountSatang <= 0 || (expectedSatang !== undefined && amountSatang !== expectedSatang)) throw new Error('ยอดเงินในสลิปไม่ตรงกับแพ็กเกจที่เลือก');
    return { reference: parsed.data.data.transRef, amountSatang, senderName: parsed.data.data.sender?.account?.name ?? null };
}
export function slipConditions(promptpay: string, amountSatang?: number) {
    const number = promptpay.replace(/\D/g, '');
    if (!/^(\d{10}|\d{13})$/.test(number)) throw new Error('ยังไม่ได้ตั้งค่าบัญชีรับชำระเงิน');
    return {
        // Database bank-reference deduplication allows recovery after an interrupted commit.
        checkDuplicate: false,
        checkReceiver: [{ accountType: number.length === 10 ? '02001' : '02002', accountNumber: number }],
        // LINE has no preselected tier. Match the exact verified amount to
        // one server-side package before creating or completing the order.
        ...(amountSatang !== undefined && { checkAmount: { type: 'eq', amount: (amountSatang / 100).toFixed(2) } }),
    };
}

export function slipVerificationEndpoint(configured?: string) {
    const fallback = 'https://connect.slip2go.com/api/verify-slip/qr-image/info';
    if (!configured) return fallback;
    const url = new URL(configured);
    // Older example environments contained only a provider homepage/base URL.
    return url.pathname === '/' ? fallback : url.toString();
}
