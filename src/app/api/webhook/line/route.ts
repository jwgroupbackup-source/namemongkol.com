import { validateSignature, type WebhookEvent } from '@line/bot-sdk';
import { createHash, randomUUID } from 'node:crypto';
import { commerceService, completeVerifiedTopup, createTopupOrder } from '@/lib/commerceServer';
import { verifyBankSlip } from '@/lib/bankSlipServer';
import { checkoutDisabled } from '@/lib/topupDestination';

const messageEndpoint = 'https://api.line.me/v2/bot/message';
const maxSlipSize = 8 * 1024 * 1024;

// Fetch and Blob run on both Workers and Node. Don't retain a request's
// credentials in a module-level SDK client or log the bank response.
async function lineRequest(url: string, accessToken: string, payload?: Record<string, unknown>) {
    const response = await fetch(url, {
        method: payload ? 'POST' : 'GET',
        headers: { Authorization: `Bearer ${accessToken}`, ...(payload && { 'Content-Type': 'application/json' }) },
        body: payload && JSON.stringify(payload),
        redirect: 'error',
        signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error('LINE request failed');
    return response;
}

export async function POST(req: Request) {
    if (checkoutDisabled()) return Response.json({ success: false }, { status: 403 });
    const channelSecret = process.env.CHANNEL_SECRET;
    const accessToken = process.env.CHANNEL_ACCESS_TOKEN;
    if (!channelSecret || !accessToken) return Response.json({ success: false }, { status: 503 });
    const body = await req.text();
    const signature = req.headers.get('x-line-signature');
    if (!signature || !validateSignature(body, channelSecret, signature)) {
        return Response.json({ success: false }, { status: 403 });
    }
    let events: WebhookEvent[];
    try {
        events = JSON.parse(body)?.events;
        if (!Array.isArray(events)) throw new Error();
    } catch {
        return Response.json({ success: false }, { status: 400 });
    }
    try {
        // Process sequentially so image downloads don't exhaust Worker memory.
        for (const event of events) await handleEvent(event, accessToken);
        return Response.json({ message: 'OK' });
    } catch {
        return Response.json({ success: false }, { status: 500 });
    }
}

async function handleEvent(event: WebhookEvent, accessToken: string) {
    if (event.type !== 'follow' && event.type !== 'message') return;
    // Do not link accounts, read slips or return payment information in groups.
    if (event.source.type !== 'user' || !event.source.userId) return;
    const lineUserId = event.source.userId;
    const reply = (text: string) => lineRequest(`${messageEndpoint}/reply`, accessToken, {
        replyToken: event.replyToken, messages: [{ type: 'text', text }],
    });
    if (event.type === 'follow') {
        await reply('ขอบคุณที่เพิ่มเพื่อน NameMongkol! 🎉\nบัญชีที่ยืนยัน LINE แล้วส่งสลิปเพื่อเติมเครดิตได้ หรือเติมเครดิตที่ https://www.namemongkol.com/topup');
        return;
    }
    if (event.message.type === 'text') {
        const email = event.message.text.trim();
        if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;
        await reply('เพื่อความปลอดภัย ระบบไม่ผูกบัญชีด้วยอีเมลในแชต กรุณาเข้าสู่ระบบและเติมเครดิตที่ https://www.namemongkol.com/topup');
        return;
    }
    if (event.message.type !== 'image') return;
    const service = commerceService();
    const { data: member, error } = await service.from('user_profiles').select('id')
        .eq('line_user_id', lineUserId).not('line_verified_at', 'is', null).maybeSingle();
    if (error) throw new Error('Unable to check LINE account');
    if (!member?.id) {
        await reply('ยังไม่พบบัญชีที่ยืนยัน LINE แล้ว กรุณาเข้าสู่ระบบและเติมเครดิตที่ https://www.namemongkol.com/topup');
        return;
    }
    if (!process.env.SLIP2GO_SECRET_KEY) {
        await reply('ระบบตรวจสลิปยังไม่พร้อม กรุณาลองใหม่ภายหลัง');
        return;
    }
    const response = await lineRequest(
        `https://api-data.line.me/v2/bot/message/${encodeURIComponent(event.message.id)}/content`,
        accessToken,
    );
    if (Number(response.headers.get('content-length')) > maxSlipSize) {
        await response.body?.cancel();
        await reply('กรุณาส่งรูปสลิปขนาดไม่เกิน 8 MB');
        return;
    }
    const file = await response.blob();
    if (!file.size || file.size > maxSlipSize) {
        await reply('กรุณาส่งรูปสลิปขนาดไม่เกิน 8 MB');
        return;
    }
    const hash = createHash('sha256').update(new Uint8Array(await file.arrayBuffer())).digest('hex');
    // Also cover older slips from before payment_history enforced uniqueness.
    const alreadySeen = async (key: 'file_hash' | 'slip_ref', value: string) => {
        const { data, error } = await service.from('slips').select('id').eq(key, value).limit(1).maybeSingle();
        if (error) throw new Error('Slip lookup failed');
        return Boolean(data);
    };
    if (await alreadySeen('file_hash', hash)) {
        await reply('สลิปนี้ถูกใช้งานแล้ว กรุณาตรวจสอบยอดเครดิตในบัญชี');
        return;
    }
    const verified = await verifyBankSlip(file, Date.now() - 24 * 60 * 60_000).catch(() => null);
    if (!verified) {
        await reply('ไม่สามารถยืนยันสลิปได้ กรุณาตรวจสอบบัญชีผู้รับและวันที่โอน หรือลองใหม่ภายหลัง');
        return;
    }
    if (await alreadySeen('slip_ref', verified.reference)) {
        await reply('สลิปนี้ถูกใช้งานแล้ว กรุณาตรวจสอบยอดเครดิตในบัญชี');
        return;
    }
    const amount = verified.amountSatang / 100;
    const { data: tier, error: pricingError } = await service.from('pricing_tiers')
        .select('id').eq('price', amount).maybeSingle();
    if (pricingError || !tier) {
        await reply('ยอดโอนไม่ตรงกับแพ็กเกจที่เปิดขาย กรุณาติดต่อแอดมินพร้อมสลิป');
        return;
    }
    const order = await createTopupOrder(member.id, tier.id, 'slip2go');
    if (verified.amountSatang !== order.amount_satang) {
        await reply('ราคาแพ็กเกจมีการเปลี่ยนแปลง กรุณาติดต่อแอดมินพร้อมสลิป');
        return;
    }
    // The same database transaction as web checkout owns deduplication,
    // credit balance, membership tier, payment record and slip insertion.
    const result = await completeVerifiedTopup({
        userId: member.id, orderId: order.id, reference: verified.reference,
        amountSatang: verified.amountSatang, gateway: 'slip2go',
        isTest: process.env.VERCEL_ENV === 'preview' || process.env.NODE_ENV !== 'production',
        slip: {
            trans_id: randomUUID(), file_hash: hash, slip_ref: verified.reference,
            sender_name: verified.senderName,
        },
    });
    await reply(`✅ ตรวจสอบสลิปเรียบร้อย\n💰 ยอดเงิน ${amount} บาท\n💎 ได้รับ ${result.credits} เครดิต\n📦 แพ็กเกจ ${order.name}\nขอบคุณที่ใช้บริการครับ 🙏`);
    const admin = process.env.LINE_ADMIN_USER_ID;
    if (admin && !result.already_processed) {
        await lineRequest(`${messageEndpoint}/push`, accessToken, {
            to: admin,
            messages: [{ type: 'text', text: `แจ้งโอนผ่าน LINE สำเร็จ\nยอดเงิน ${amount} บาท\nเครดิต ${result.credits}\nรายการ ${result.transaction_id}` }],
        }).catch(() => console.error('[line-webhook] admin notification failed'));
    }
}
