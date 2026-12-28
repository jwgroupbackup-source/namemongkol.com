import { usesWorkerCredits } from '@/lib/cloudflareAccess';
export const purchaseInProgress = 'กำลังทำรายการในหน้าต่างอื่น กรุณารอให้เสร็จแล้วตรวจยอดเครดิตก่อนทำรายการต่อ';

// A second tab must not queue a charge behind the one already confirmed.
// Keep the normal request path on the main site and in older browsers.
export async function submitPurchase(userId: string, send: () => Promise<Response>): Promise<Response> {
    if (!usesWorkerCredits() || typeof navigator === 'undefined' || !navigator.locks?.request) {
        return send();
    }
    return navigator.locks.request('nm:purchase:' + userId, { ifAvailable: true }, lock => {
        if (lock) return send();
        return Response.json({ success: false, code: 'PURCHASE_IN_PROGRESS', error: purchaseInProgress },
            { status: 409, headers: { 'Cache-Control': 'no-store' } });
    });
}
