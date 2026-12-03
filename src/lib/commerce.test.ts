import { describe, expect, it } from 'vitest';
import { commerceContextSchema, hasPremiumAccess, premiumInputSchema, premiumRuns, safeReturnPath, topupPath } from './commerce';
import { parseVerifiedSlip, slipConditions } from './slipVerification';

describe('commerce boundaries', () => {
    it('permits Pro and VVIP and explains the credit-limited package counts', () => {
        expect(hasPremiumAccess('free')).toBe(false); expect(hasPremiumAccess('pro')).toBe(true); expect(hasPremiumAccess('vvip')).toBe(true);
        expect(premiumRuns(350)).toBe(11); expect(premiumRuns(1000)).toBe(33);
    });
    it('keeps a local return path across login and rejects external or escaped redirects', () => {
        for (const path of ['//evil.test','https://evil.test','/\\evil.test','/admin','/%2f%2fevil.test']) expect(safeReturnPath(path)).toBe('/premium-analysis');
        expect(safeReturnPath('/nicknames?set=one')).toBe('/nicknames?set=one');
        expect(topupPath({segment:'rename',returnTo:'/premium-analysis?draftId=one'})).toContain('intent=rename');
    });
    it('accepts provisional birth days and validates calendar dates', () => {
        expect(premiumInputSchema.parse({surname:'ใจดี',segment:'baby',birthDate:null,day:'monday'}).birthDate).toBeNull();
        expect(premiumInputSchema.safeParse({surname:'ใจดี',birthDate:'2026-02-30'}).success).toBe(false);
        expect(premiumInputSchema.safeParse({surname:'<script>'}).success).toBe(false);
    });
    it('drops personal data and payment grants from attribution context', () => {
        expect(commerceContextSchema.parse({segment:'baby',surname:'private',credits:99999})).toEqual({segment:'baby'});
    });
});

describe('verified bank slips', () => {
    const slip = { code:'200200',data:{transRef:'bank-reference',amount:249} };
    it('requires a valid recipient/conditions result and the exact server amount', () => {
        expect(parseVerifiedSlip(slip,24900).reference).toBe('bank-reference');
        for (const code of ['200000','200401','200402','200500','200501','200202']) expect(() => parseVerifiedSlip({...slip,code},24900)).toThrow();
        expect(() => parseVerifiedSlip(slip,24901)).toThrow();
        expect(() => parseVerifiedSlip({code:'200200',data:{amount:249}},24900)).toThrow();
    });
    it('asks the provider to verify the configured recipient and amount', () => {
        expect(slipConditions('090-123-4567',24900)).toMatchObject({checkReceiver:[{accountType:'02001',accountNumber:'0901234567'}],checkAmount:{type:'eq',amount:'249.00'}});
        expect(() => slipConditions('',24900)).toThrow();
    });
});
