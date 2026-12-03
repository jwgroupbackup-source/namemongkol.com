import type Stripe from 'stripe';
import { completeVerifiedTopup, commerceService } from './commerceServer';

export async function fulfillStripeSession(session: Stripe.Checkout.Session, expectedUserId?: string) {
    const userId = session.metadata?.user_id;
    const orderId = session.metadata?.order_id;
    if (!userId || !orderId || (expectedUserId && userId !== expectedUserId)) throw new Error('ไม่พบรายการชำระเงินของบัญชีนี้');
    if (session.payment_status !== 'paid' || session.currency !== 'thb' || session.mode !== 'payment' || !session.amount_total) throw new Error('รายการยังไม่ได้รับการยืนยันเงิน');
    const { data: order, error } = await commerceService().from('topup_orders').select('user_id,gateway').eq('id', orderId).maybeSingle();
    if (error || !order || order.user_id !== userId || order.gateway !== 'stripe') throw new Error('ไม่พบรายการชำระเงินของบัญชีนี้');
    return completeVerifiedTopup({ userId, orderId, reference: session.id, amountSatang: session.amount_total, gateway: 'stripe', isTest: !session.livemode });
}
