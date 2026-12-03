import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(()=>({user:{id:'session-owner',is_anonymous:false} as {id:string;is_anonymous:boolean}|null,rpc:vi.fn()}));
vi.mock('@/lib/comparisonReportServer',async()=>{const {NextResponse}=await import('next/server');return {reportAuth:async()=>({user:mocks.user}),reportResponse:(body:unknown,status=200)=>NextResponse.json(body,{status}),reportFailure:(status:number,error:string)=>NextResponse.json({success:false,error},{status})};});
vi.mock('@/lib/commerceServer',()=>({commerceService:()=>({rpc:mocks.rpc})}));
vi.mock('@/lib/premiumAnalysisServer',()=>({draftTokenHash:()=> 'server-token-hash'}));
import { POST } from './route';
const input={draftId:'10000000-0000-4000-8000-000000000001',token:'a'.repeat(64),requestId:'10000000-0000-4000-8000-000000000002'};
const request=(body:unknown=input)=>new Request('https://example.test/api/premium-analysis/unlock',{method:'POST',body:JSON.stringify(body)});
describe('premium unlock API',()=>{
    beforeEach(()=>{mocks.user={id:'session-owner',is_anonymous:false};mocks.rpc.mockReset();mocks.rpc.mockResolvedValue({data:{status:'unlocked',results:[{name:'ชื่อ'}],remaining_credits:320},error:null});});
    it('uses the authenticated owner and server token hash, ignoring supplied owner and price',async()=>{
        const response=await POST(request({...input,userId:'other',cost:0}));
        expect(await response.json()).toMatchObject({success:true,remainingCredits:320});
        expect(mocks.rpc).toHaveBeenCalledWith('unlock_premium_analysis',{p_user_id:'session-owner',p_draft_id:input.draftId,p_token_hash:'server-token-hash',p_request_id:input.requestId});
    });
    it('rejects guests and malformed input without invoking a debit',async()=>{
        mocks.user=null;expect((await POST(request())).status).toBe(401);
        mocks.user={id:'owner',is_anonymous:false};expect((await POST(request({...input,token:'bad'}))).status).toBe(400);
        expect(mocks.rpc).not.toHaveBeenCalled();
    });
    it('handles insufficient credit, ownership, expired previews and retry results',async()=>{
        for(const [status,http] of [['insufficient_credits',402],['membership_required',403],['not_found',404],['expired',410]] as const){mocks.rpc.mockResolvedValueOnce({data:{status},error:null});expect((await POST(request())).status).toBe(http);}
        mocks.rpc.mockResolvedValueOnce({data:{status:'already_unlocked',results:[{name:'เดิม'}],remaining_credits:320},error:null});
        expect(await(await POST(request())).json()).toMatchObject({success:true,status:'already_unlocked',remainingCredits:320});
    });
});
