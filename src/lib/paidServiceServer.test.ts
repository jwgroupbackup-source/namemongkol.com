import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('./creditServiceKey', () => ({ creditServiceKey: vi.fn() }));
const mocks=vi.hoisted(()=>({user:{id:'owner',is_anonymous:false} as {id:string;is_anonymous:boolean}|null,previous:null as unknown,credits:30,rpc:vi.fn(),generate:vi.fn()}));
vi.mock('./comparisonReportServer',async()=>{const {NextResponse}=await import('next/server');return {reportAuth:async()=>({user:mocks.user}),reportResponse:(body:unknown,status=200)=>NextResponse.json(body,{status}),reportFailure:(status:number,error:string)=>NextResponse.json({success:false,error},{status})};});
vi.mock('./commerceServer',()=>({commerceService:()=>({from:(table:string)=>{const chain={select:()=>chain,eq:()=>chain,maybeSingle:async()=>({data:table==='paid_service_results'?mocks.previous:{credits:mocks.credits,welcome_credits:0},error:null})};return chain;},rpc:mocks.rpc})}));
import { withPaidService } from './paidServiceServer';
const body={name:'ชื่อ',purpose:'self',gender:'female',requestId:'10000000-0000-4000-8000-000000000001'};
const request=()=>new Request('https://example.test/api/analyze-aura',{method:'POST',body:JSON.stringify(body)});
describe('paid result delivery',()=>{
    beforeEach(()=>{mocks.user={id:'owner',is_anonymous:false};mocks.previous=null;mocks.credits=30;vi.clearAllMocks();mocks.generate.mockImplementation(async()=>Response.json({success:true,data:{result:'ready'}}));mocks.rpc.mockResolvedValue({data:{status:'completed',result:{success:true,data:{result:'ready'}},remaining_credits:20},error:null});});
    it('requires an account and sufficient credit before invoking AI',async()=>{
        mocks.user=null;expect((await withPaidService(request(),'aura',mocks.generate)).status).toBe(401);
        mocks.user={id:'owner',is_anonymous:false};mocks.credits=0;expect((await withPaidService(request(),'aura',mocks.generate)).status).toBe(402);
        expect(mocks.generate).not.toHaveBeenCalled();expect(mocks.rpc).not.toHaveBeenCalled();
    });
    it('never debits when generation fails',async()=>{
        mocks.generate.mockResolvedValue(Response.json({error:'provider unavailable'},{status:502}));
        expect((await withPaidService(request(),'aura',mocks.generate)).status).toBe(502);expect(mocks.rpc).not.toHaveBeenCalled();
    });
    it('commits only a successful result and restores a lost response without a new AI call',async()=>{
        expect(await(await withPaidService(request(),'aura',mocks.generate)).json()).toMatchObject({success:true,remainingCredits:20});
        const inputHash=createHash('sha256').update(JSON.stringify({name:body.name,purpose:body.purpose,gender:body.gender})).digest('hex');
        mocks.previous={service_key:'aura',input_hash:inputHash,result:{success:true,data:{result:'saved'}}};mocks.credits=0;
        const result=await withPaidService(request(),'aura',mocks.generate);
        expect(await result.json()).toMatchObject({data:{result:'saved'}});expect(mocks.generate).toHaveBeenCalledTimes(1);expect(mocks.rpc).toHaveBeenCalledTimes(1);
    });
});
