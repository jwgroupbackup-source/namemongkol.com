import { usesWorkerCredits } from '@/lib/cloudflareAccess';
import { PHONE_AI_COST } from './phoneAiPromptDefaults';
import { submitPurchase } from './previewPurchase';

export const paidAnalysisCosts = { aura: 10, palm: 20, 'phone-ai': PHONE_AI_COST } as const;
export type PaidAnalysis = keyof typeof paidAnalysisCosts;

export function submitPaidAnalysis(
    service: PaidAnalysis, userId: string, balance: number, input: object, signal: AbortSignal,
) {
    const headers = new Headers({ 'Content-Type': 'application/json' });
    if (usesWorkerCredits()) {
        headers.set('X-NM-Account', userId);
        headers.set('X-NM-Confirmed-Cost', String(paidAnalysisCosts[service]));
        headers.set('X-NM-Expected-Balance', String(balance));
    }
    return submitPurchase(userId, () => fetch('/api/analyze-' + service, {
        method: 'POST', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
        headers, body: JSON.stringify(input), signal,
    }));
}
