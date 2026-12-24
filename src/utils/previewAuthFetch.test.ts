import { afterEach, expect, it, vi } from 'vitest';
import { previewAuthFetch } from './previewAuthFetch';

afterEach(() => { vi.unstubAllGlobals(); });

it('permits only the session and profile requests needed by the preview UI', async () => {
    const project = 'https://project.supabase.co';
    const allowed = previewAuthFetch(project);
    const network = vi.fn(async () => Response.json({}));
    vi.stubGlobal('fetch', network);
    for (const [method, path] of [
        ['GET', '/auth/v1/user'], ['GET', '/rest/v1/user_profiles?select=credits'],
        ['POST', '/auth/v1/logout?scope=local'], ['POST', '/auth/v1/token?grant_type=refresh_token'],
    ]) {
        expect((await allowed(project + path, { method })).status).toBe(200);
    }
    for (const [method, path] of [
        ['POST', '/auth/v1/logout?scope=global'], ['POST', '/auth/v1/signup'],
        ['POST', '/auth/v1/token?grant_type=password'], ['PUT', '/auth/v1/user'],
        ['PATCH', '/rest/v1/user_profiles'], ['POST', '/rest/v1/rpc/spend_credits'],
        ['GET', '/rest/v1/rpc/spend_credits'], ['GET', '//other.test/auth/v1/user'],
    ]) {
        expect((await allowed(new URL(path, project), { method })).status).toBe(403);
    }
    expect(network).toHaveBeenCalledTimes(4);
});
