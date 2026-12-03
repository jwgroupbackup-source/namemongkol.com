import { reportService } from './comparisonReportServer';
import { commerceContextSchema, pricingTierSchema, type CommerceContext } from './commerce';

export function commerceService() {
    const service = reportService();
    if (!service) throw new Error('ระบบชำระเงินยังไม่พร้อม กรุณาลองใหม่ภายหลัง');
    return service;
}

export async function getServerPackage(packageId: string) {
    const service = commerceService();
    const { data, error } = await service.from('pricing_tiers').select('id,name,price,credits,description,popular,color').eq('id', packageId).maybeSingle();
    if (error) throw new Error('ไม่สามารถตรวจสอบแพ็กเกจได้');
    const parsed = pricingTierSchema.safeParse(data);
    if (!parsed.success) throw new Error('ไม่พบแพ็กเกจที่เลือก');
    return parsed.data;
}

// The restored checkout sends price/credits. Match them to an existing server
// package; never use browser values as the amount or credit grant.
export async function getLegacyServerPackage(price: number, credits: number) {
    if (!Number.isFinite(price) || price <= 0 || !Number.isSafeInteger(credits) || credits <= 0) throw new Error('ไม่พบแพ็กเกจที่เลือก');
    const { data, error } = await commerceService().from('pricing_tiers').select('id').eq('price', price).eq('credits', credits).maybeSingle();
    if (error || !data) throw new Error('ไม่พบแพ็กเกจที่เลือก');
    return getServerPackage(data.id);
}

export async function completeVerifiedTopup(input: {
    userId: string; orderId: string; reference: string; amountSatang: number;
    gateway: 'stripe' | 'slip2go'; isTest?: boolean;
    slip?: { file_hash: string; trans_id: string; slip_ref: string; sender_name: string | null };
}) {
    const service = commerceService();
    const { data, error } = await service.rpc('complete_verified_topup', {
        p_user_id: input.userId, p_order_id: input.orderId, p_reference: input.reference,
        p_amount_satang: input.amountSatang, p_gateway: input.gateway,
        p_is_test: input.isTest ?? false, p_slip: input.slip ?? {},
    });
    if (error) throw new Error('ยังยืนยันการเพิ่มเครดิตไม่ได้ กรุณาลองตรวจสอบรายการเดิมอีกครั้ง');
    if (!data?.success) throw new Error(data?.message ?? 'ไม่สามารถเติมเครดิตได้');
    return data as { success: true; credits: number; tier: string; already_processed: boolean; transaction_id: string };
}

export async function createTopupOrder(userId: string, packageId: string, gateway: 'stripe' | 'slip2go', context: CommerceContext = {}) {
    const tier = await getServerPackage(packageId);
    const service = commerceService();
    const { data, error } = await service.from('topup_orders').insert({
        user_id: userId, package_id: tier.id, amount_satang: Math.round(tier.price * 100),
        credits: tier.credits, membership_tier: tier.id === 'tier_whale' ? 'vvip' : tier.id === 'tier_pro' ? 'pro' : 'free',
        gateway, context: commerceContextSchema.parse(context),
    }).select('id,amount_satang,credits,expires_at').single();
    if (error || !data) throw new Error('ไม่สามารถเตรียมรายการชำระเงินได้ กรุณาลองใหม่');
    return { ...data, price: tier.price, name: tier.name, packageId: tier.id };
}
