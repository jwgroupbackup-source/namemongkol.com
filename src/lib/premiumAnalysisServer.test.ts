import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ insert: vi.fn(), single: vi.fn(), results: Array.from({length:20},(_,index)=>({name:`ชื่อ${index}`,grade:'A',totalScore:54,meaning:'ตัวอย่าง',notes:[]})) }));
vi.mock('./premiumNameDetails',()=>({fetchPublicPremiumNameDetails:vi.fn(async()=>[])}));
vi.mock('./premiumNameCatalog',()=>({buildPremiumNameCatalog:vi.fn(()=>[])}));
vi.mock('@/utils/premiumAnalysisUtils',()=>({generatePremiumNames:vi.fn(()=>mocks.results),getAstrologicalDay:vi.fn(()=> 'monday')}));
vi.mock('./commerceServer',()=>({commerceService:()=>({from:()=>({insert:mocks.insert})})}));
import { createPremiumPreview, draftTokenHash } from './premiumAnalysisServer';
import { premiumInputSchema } from './commerce';

describe('personalized preview boundary',()=>{
    beforeEach(()=>{
        mocks.insert.mockReset(); mocks.single.mockReset();
        mocks.single.mockResolvedValue({data:{id:'draft',expires_at:'2026-12-04T00:00:00Z'},error:null});
        mocks.insert.mockImplementation(()=>({select:()=>({single:mocks.single}),error:null}));
    });
    it('stores 20 names server-side but only returns three names and an opaque token',async()=>{
        const result = await createPremiumPreview(premiumInputSchema.parse({surname:'ใจดี'}),{session_id:'test_session'},null,true);
        expect(result?.preview).toHaveLength(3); expect(result?.total).toBe(20);
        expect(JSON.stringify(result)).not.toContain('ชื่อ19');
        expect(result?.token).toMatch(/^[0-9a-f]{64}$/);
        expect(mocks.insert.mock.calls[0][0]).toMatchObject({snapshot:mocks.results,token_hash:draftTokenHash(result!.token),is_test:true});
        expect(mocks.insert.mock.calls[0][0]).not.toHaveProperty('token');
    });
    it('fails without returning a purchasable preview when storage fails',async()=>{
        mocks.single.mockResolvedValue({data:null,error:{code:'42P01'}});
        await expect(createPremiumPreview(premiumInputSchema.parse({surname:'ใจดี'}),{},null,true)).rejects.toThrow();
    });
});
