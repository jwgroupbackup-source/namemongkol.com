import 'server-only';
import { commerceService } from './commerceServer';
import { parseVerifiedSlip, slipConditions, slipVerificationEndpoint } from './slipVerification';
import { checkoutDisabled } from './topupDestination';

const recipientKeys = ['promptpay_number', 'promptpay_id', 'promptpay', 'promptpay_phone', 'promptpay_account'];
export class SlipServiceError extends Error {
    constructor(public status: number, message: string) { super(message); }
}

// Both the website and LINE must verify the same recipient and date window.
export async function verifyBankSlip(file: Blob, earliestTransfer: number, expectedSatang?: number) {
    if (checkoutDisabled()) throw new SlipServiceError(403, 'กรุณาตรวจสอบสลิปที่เว็บไซต์หลัก');
    const secret = process.env.SLIP2GO_SECRET_KEY;
    if (!secret) throw new SlipServiceError(503, 'ระบบตรวจสลิปยังไม่พร้อม กรุณาลองใหม่ภายหลัง');
    const { data, error } = await commerceService().from('app_settings').select('key,value').in('key', recipientKeys);
    if (error) throw new SlipServiceError(503, 'ไม่สามารถตรวจสอบบัญชีรับเงินได้');
    const values = new Map((data ?? []).map(row => [row.key, row.value]));
    const recipient = recipientKeys.map(key => values.get(key)).find(Boolean) ?? '';
    const body = new FormData();
    body.append('file', file, 'slip.jpg');
    body.append('payload', JSON.stringify({
        ...slipConditions(recipient, expectedSatang),
        checkDate: { type: 'gte', date: new Date(earliestTransfer).toISOString() },
    }));
    const response = await fetch(slipVerificationEndpoint(process.env.SLIP2GO_ENDPOINT), {
        method: 'POST', headers: { Authorization: `Bearer ${secret}`, Accept: 'application/json' }, body,
        signal: AbortSignal.timeout(20_000), redirect: 'error',
    });
    if (!response.ok) throw new SlipServiceError(502, 'ระบบธนาคารยังตรวจสอบสลิปไม่ได้ กรุณาลองรายการเดิมอีกครั้ง');
    return parseVerifiedSlip(await response.json(), expectedSatang);
}
