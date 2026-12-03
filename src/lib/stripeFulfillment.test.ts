import type Stripe from 'stripe';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(()=>({complete:vi.fn(),order:vi.fn()}));
vi.mock('./commerceServer',()=>({completeVerifiedTopup:mocks.complete,commerceService:()=>({from:()=>({select:()=>({eq:()=>({maybeSingle:mocks.order})})})})}));
import { fulfillStripeSession } from './stripeFulfillment';
const session = {id:'cs_test_fixture',metadata:{user_id:'owner',order_id:'order'},payment_status:'paid',currency:'thb',mode:'payment',amount_total:24900,livemode:false} as unknown as Stripe.Checkout.Session;
describe('Stripe fulfillment',()=>{
    beforeEach(()=>{vi.clearAllMocks();mocks.order.mockResolvedValue({data:{user_id:'owner',gateway:'stripe'},error:null});mocks.complete.mockResolvedValue({credits:350,already_processed:false});});
    it('binds a paid session to its owner and server order and marks sandbox transactions',async()=>{
        await fulfillStripeSession(session,'owner');
        expect(mocks.complete).toHaveBeenCalledWith({userId:'owner',orderId:'order',reference:'cs_test_fixture',amountSatang:24900,gateway:'stripe',isTest:true});
    });
    it('rejects another account, unpaid sessions, wrong currency and missing orders before granting credits',async()=>{
        await expect(fulfillStripeSession(session,'other')).rejects.toThrow();
        await expect(fulfillStripeSession({...session,payment_status:'unpaid'},'owner')).rejects.toThrow();
        await expect(fulfillStripeSession({...session,currency:'usd'},'owner')).rejects.toThrow();
        mocks.order.mockResolvedValue({data:null,error:null});
        await expect(fulfillStripeSession(session,'owner')).rejects.toThrow();
        expect(mocks.complete).not.toHaveBeenCalled();
    });
});
