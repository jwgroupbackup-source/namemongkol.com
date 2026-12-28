'use server';

import { revalidateTag, revalidatePath } from 'next/cache';
import { requireAdminRead } from '@/lib/adminRead';

/**
 * Invalidates the articles cache. Call after admin creates/updates/deletes articles.
 */
export async function revalidateArticles(slug?: string): Promise<void> {
    const { denied } = await requireAdminRead();
    if (denied) throw new Error('เฉพาะผู้ดูแลระบบที่เข้าสู่ระบบแล้ว');
    if (slug && (typeof slug !== 'string' || slug.length > 255 || /[\\/?#]/.test(slug) || slug === '..')) {
        throw new Error('ลิงก์บทความไม่ถูกต้อง');
    }
    revalidateTag('articles', 'max');
    revalidatePath('/articles');

    if (slug) {
        revalidatePath(`/articles/${slug}`);
    }
}
