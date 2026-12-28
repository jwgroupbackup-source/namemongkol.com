import { usesWorkerCredits } from '@/lib/cloudflareAccess';
import { submitPurchase } from './previewPurchase';

type Details = {
    count?: number;
    wallpaperId?: string | number;
    history?: {
        selectedDay: string;
        selectedScore: string | number;
        leadingChar: string;
        selectedLetter: string;
        names: Array<{ name: string; totalScore: number; suitableDays: string[]; scoreBreakdown: string[] }>;
    };
};

const unknown = 'ยังยืนยันผลไม่ได้ กรุณาตรวจยอดเครดิตก่อนทำรายการใหม่';

export async function debitPreviewCredits(service: string, userId: string, confirmedCost: number,
    expectedBalance: number, details?: Details) {
    if (!usesWorkerCredits() || !userId || !Number.isSafeInteger(expectedBalance)) {
        return { error: { message: 'กรุณาตรวจสอบบัญชีและยอดเครดิตอีกครั้ง' } };
    }
    try {
        const response = await submitPurchase(userId, () => fetch('/api/credits/debit', {
            method: 'POST', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ service, expectedUser: userId, confirmedCost, expectedBalance, details }),
        }));
        const result = await response.json();
        if (response.ok && result.success === true && result.charged === confirmedCost) {
            return result.recorded === false ? { error: null, recorded: false } : { error: null };
        }
        return { error: { message: typeof result.error === 'string' ? result.error : unknown } };
    } catch {
        // A response lost after dispatch does not mean the charge failed.
        return { error: { message: unknown } };
    }
}
