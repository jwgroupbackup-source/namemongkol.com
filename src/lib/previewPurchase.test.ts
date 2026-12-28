import { afterEach, expect, it, vi } from 'vitest';
import { submitPurchase } from './previewPurchase';

afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

it('never queues another debit in a second preview tab', async () => {
    vi.stubEnv('NEXT_PUBLIC_CF_PREVIEW', '1');
    const request = vi.fn((_key, _options, action) => action(null));
    vi.stubGlobal('navigator', { locks: { request } });
    const send = vi.fn();
    const response = await submitPurchase('user1', send);
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ code: 'PURCHASE_IN_PROGRESS' });
    expect(request).toHaveBeenCalledWith('nm:purchase:user1', { ifAvailable:true }, expect.any(Function));
    expect(send).not.toHaveBeenCalled();
});

it('sends once with a lock, without browser locks, or on the main site', async () => {
    const send = vi.fn(async () => Response.json({ success: true }));
    const request = vi.fn((_key, _options, action) => action({}));
    vi.stubEnv('NEXT_PUBLIC_CF_PREVIEW', '1');
    vi.stubGlobal('navigator', { locks: { request } });
    await submitPurchase('user1', send);
    vi.stubEnv('NEXT_PUBLIC_CF_PREVIEW', '0');
    await submitPurchase('user1', send);
    vi.stubEnv('NEXT_PUBLIC_CF_PREVIEW', '1');
    vi.stubGlobal('navigator', {});
    await submitPurchase('user1', send);
    expect(request).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(3);
});
