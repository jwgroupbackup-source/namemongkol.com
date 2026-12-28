'use server';

import Stripe from 'stripe';
import { createClient } from '@/utils/supabaseServer';
import { commerceContextSchema, safeReturnPath, type CommerceContext } from '@/lib/commerce';
import { createTopupOrder, getLegacyServerPackage } from '@/lib/commerceServer';
import { fulfillStripeSession } from '@/lib/stripeFulfillment';
import { siteUrl } from '@/lib/seo';
import { checkoutDisabled } from '@/lib/topupDestination';

function stripeClient() {
    if (!process.env.STRIPE_SECRET_KEY) throw new Error('ระบบชำระเงินยังไม่พร้อม');
    return new Stripe(process.env.STRIPE_SECRET_KEY, { httpClient: Stripe.createFetchHttpClient() });
}

export async function createPromptPayCheckoutSession(packageOrPrice: string | number, contextOrCredits: CommerceContext | number = {}, returnToOrName?: string) {
    if (checkoutDisabled()) throw new Error('กรุณาเติมเครดิตที่เว็บไซต์หลัก');
    const client = await createClient();
    const { data: { user } } = await client.auth.getUser();
    if (!user || user.is_anonymous) throw new Error('กรุณาเข้าสู่ระบบก่อนเติมเครดิต');
    const legacy = typeof packageOrPrice === 'number';
    const packageId = legacy ? (await getLegacyServerPackage(packageOrPrice, typeof contextOrCredits === 'number' ? contextOrCredits : 0)).id : packageOrPrice;
    const context = commerceContextSchema.parse(typeof contextOrCredits === 'number' ? {} : contextOrCredits);
    const returnTo = legacy ? '/topup' : returnToOrName;
    const stripe = stripeClient();
    const order = await createTopupOrder(user.id, packageId, 'stripe', context);
    const base = (process.env.NEXT_PUBLIC_BASE_URL || siteUrl).replace(/\/$/, '');
    const params = new URLSearchParams({ returnTo: safeReturnPath(returnTo) });
    if (context.segment) params.set('intent', context.segment);
    const session = await stripe.checkout.sessions.create({
        payment_method_types: ['promptpay'], mode: 'payment', client_reference_id: order.id,
        line_items: [{ price_data: { currency: 'thb', product_data: { name: order.name, description: `${order.credits} เครดิต` }, unit_amount: order.amount_satang }, quantity: 1 }],
        success_url: `${base}/topup?${params}&payment_status=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${base}/topup?${params}&payment_status=cancelled`,
        metadata: { user_id: user.id, order_id: order.id },
    }, { idempotencyKey: `topup:${order.id}` });
    if (!session.url) throw new Error('ไม่สามารถเปิดรายการชำระเงินได้');
    return { url: session.url };
}

export async function verifyPromptPayTransaction(sessionId: string) {
    if (checkoutDisabled()) return { success: false, message: 'กรุณาตรวจสอบการชำระเงินที่เว็บไซต์หลัก' };
    const client = await createClient();
    const { data: { user } } = await client.auth.getUser();
    if (!user || user.is_anonymous) return { success: false, message: 'กรุณาเข้าสู่ระบบอีกครั้ง' };
    try {
        if (!/^cs_[a-zA-Z0-9_]+$/.test(sessionId)) throw new Error('รายการชำระเงินไม่ถูกต้อง');
        const session = await stripeClient().checkout.sessions.retrieve(sessionId);
        const result = await fulfillStripeSession(session, user.id);
        return { success: true, credits: result.credits, alreadyProcessed: result.already_processed };
    } catch (error) {
        return { success: false, message: error instanceof Error ? error.message : 'ไม่สามารถยืนยันรายการได้ กรุณาลองรายการเดิมอีกครั้ง' };
    }
}
