'use server';

import { revalidateTag } from 'next/cache';
import { requireAdminRead } from '@/lib/adminRead';

/**
 * Invalidates cached app settings after admin updates tracking, payment, or prompt settings.
 */
export async function revalidateSettings(): Promise<void> {
    const { denied } = await requireAdminRead();
    if (denied) throw new Error('เฉพาะผู้ดูแลระบบที่เข้าสู่ระบบแล้ว');
    revalidateTag('settings', 'max');
}
