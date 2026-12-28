import { usesWorkerCredits } from '@/lib/cloudflareAccess';
import { debitPreviewCredits } from '@/lib/previewDebit';
import { topupHref } from '@/lib/topupDestination';
import { withWallpaperTimeout } from '@/lib/wallpaperRequest';
import { supabase } from '@/utils/supabase';

type DebitService = 'name-generator' | 'home-analysis' | 'certificate' | 'custom-wallpaper'
    | 'wallpaper' | 'name-analysis' | 'premium-search';

export { topupHref, topupLabel } from '@/lib/topupDestination';

export function openTopup(router: { push(path: string): void }) {
    if (process.env.NEXT_PUBLIC_CF_PREVIEW === '1') window.location.assign(topupHref);
    else router.push(topupHref);
}

// Called after explicit confirmation only. A declined or ambiguous debit must never
// fall back to another transport, since the first request may already have settled.
export async function confirmedDebit(
    service: DebitService,
    userId: string,
    amount: number,
    balance: number,
    details?: Parameters<typeof debitPreviewCredits>[4],
): Promise<{ error: { message: string } | null; recorded?: boolean }> {
    if (!userId || !Number.isSafeInteger(amount) || amount <= 0 || !Number.isFinite(balance) || balance < amount) {
        return { error: { message: 'ยอดเครดิตไม่เพียงพอหรือไม่ถูกต้อง' } };
    }
    try {
        if (usesWorkerCredits()) {
            return await debitPreviewCredits(service, userId, amount, balance, details);
        }
        const { data: { session }, error } = await supabase.auth.getSession();
        if (error || !session || session.user.id !== userId || session.user.is_anonymous) {
            return { error: { message: 'บัญชีเปลี่ยนหรือเซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง' } };
        }
        const result = service === 'wallpaper'
            ? await withWallpaperTimeout(signal => supabase.rpc('deduct_credits', { amount }).abortSignal(signal), 15_000)
            : await supabase.rpc('deduct_credits', { amount });
        return { error: result.error };
    } catch {
        return { error: { message: 'ยังยืนยันรายการเครดิตไม่ได้ กรุณาตรวจสอบยอดก่อนลองใหม่' } };
    }
}
