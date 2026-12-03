import Stripe from 'stripe';
import { fulfillStripeSession } from '@/lib/stripeFulfillment';

export async function POST(request: Request) {
    const key = process.env.STRIPE_SECRET_KEY, secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!key || !secret) return Response.json({ success: false }, { status: 503 });
    const stripe = new Stripe(key);
    let event: Stripe.Event;
    try {
        event = stripe.webhooks.constructEvent(await request.text(), request.headers.get('stripe-signature') || '', secret);
    } catch { return Response.json({ success: false }, { status: 400 }); }
    if (event.type !== 'checkout.session.completed' && event.type !== 'checkout.session.async_payment_succeeded') return Response.json({ received: true });
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.payment_status !== 'paid') return Response.json({ received: true });
    try { await fulfillStripeSession(session); return Response.json({ received: true }); }
    catch { return Response.json({ success: false }, { status: 500 }); }
}
