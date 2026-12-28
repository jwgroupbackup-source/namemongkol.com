import { afterEach, expect, it, vi } from 'vitest';
import { restrictedAdminReport, usesWorkerCredits } from './cloudflareAccess';
import { adminServiceKey } from './adminServiceKey';
import { checkoutDisabled } from './topupDestination';
import { catalogPurchaseConflict } from './catalogPurchase';

afterEach(() => vi.unstubAllEnvs());

it('isolates staging admin credentials while retaining the confirmed debit protocol', async () => {
    vi.stubEnv('NEXT_PUBLIC_CF_PREVIEW', '0');
    vi.stubEnv('NEXT_PUBLIC_CF_WORKER', '1');
    vi.stubEnv('NEXT_PUBLIC_CF_STAGING', '1');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-fixture');
    vi.stubEnv('NM_PREMIUM_SUPABASE_SECRET', 'credit-test-fixture');
    expect(await adminServiceKey()).toBeUndefined();
    expect(usesWorkerCredits()).toBe(true);
    expect(checkoutDisabled()).toBe(true);
    const request = new Request('https://example.test/api/nicknames/unlock', { method: 'POST' });
    expect(catalogPurchaseConflict(request, 'member', 10)?.status).toBe(409);
    request.headers.set('x-nm-account', 'member');
    request.headers.set('x-nm-confirmed-cost', '10');
    expect(catalogPurchaseConflict(request, 'member', 10)).toBeUndefined();
    for (const path of ['analysis-results', 'returning-members', 'page-traffic', 'search-console']) {
        expect(restrictedAdminReport('/admin/' + path + '.rsc')).toBe(true);
        expect(restrictedAdminReport('/api/admin/' + path + '/workbook')).toBe(true);
    }
    expect(restrictedAdminReport('/admin/reviews')).toBe(false);
    expect(restrictedAdminReport('/admin/slips')).toBe(false);
});

it('keeps production reports and checkout independent of the Worker credit protocol', async () => {
    vi.stubEnv('NEXT_PUBLIC_CF_PREVIEW', '0');
    vi.stubEnv('NEXT_PUBLIC_CF_STAGING', '0');
    vi.stubEnv('NEXT_PUBLIC_CF_WORKER', '1');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'production-fixture');
    expect(usesWorkerCredits()).toBe(true);
    expect(await adminServiceKey()).toBe('production-fixture');
    expect(restrictedAdminReport('/admin/analysis-results')).toBe(false);
    expect(checkoutDisabled()).toBe(false);
});
