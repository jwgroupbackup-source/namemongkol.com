import { usesWorkerCredits } from '@/lib/cloudflareAccess';
import { submitPurchase } from './previewPurchase';

export { topupHref as catalogTopupUrl } from './topupDestination';

// The account and cost are what the member saw at confirmation time.
// The server always takes the actual owner and price from its own data.
export function submitCatalogPurchase(
    path: string,
    userId: string,
    cost: number,
    body: unknown,
    signal?: AbortSignal,
) {
    return submitPurchase(userId, () => fetch(path, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-NM-Account': userId,
            'X-NM-Confirmed-Cost': String(cost),
        },
        body: JSON.stringify(body),
        cache: 'no-store',
        signal,
    }));
}

export function catalogPurchaseConflict(request: Request, userId: string, cost: number) {
    const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };
    const origin = request.headers.get('origin');
    if (origin && origin !== new URL(request.url).origin) {
        return Response.json({ success: false, error: 'แหล่งคำขอไม่ถูกต้อง' }, { status: 403, headers });
    }
    const account = request.headers.get('X-NM-Account');
    const confirmedCost = request.headers.get('X-NM-Confirmed-Cost');
    // Older main-site clients may still be open during deployment.
    if (!usesWorkerCredits() && account === null && confirmedCost === null) return;
    if (account !== userId || confirmedCost !== String(cost)) {
        return Response.json({
            success: false,
            code: 'CONFIRMATION_CHANGED',
            error: 'บัญชีหรือราคาเปลี่ยนไป กรุณารีเฟรชหน้าแล้วยืนยันใหม่ ไม่มีการหักเครดิต',
        }, { status: 409, headers });
    }
}
