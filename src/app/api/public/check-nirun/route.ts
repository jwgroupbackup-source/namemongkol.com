import { checkNirunName } from '@/app/actions/checkNirunName';

// Vinext preview keeps Server Actions disabled. Expose just the read-only
// lookup, without putting someone's name in URLs, logs or shared caches.
export async function POST(request: Request) {
    if (process.env.NEXT_PUBLIC_CF_PREVIEW !== '1') return new Response(null, { status: 404 });
    const headers = { 'Cache-Control': 'private, no-store' };
    if (request.headers.get('origin') !== new URL(request.url).origin ||
        !/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) {
        return Response.json({ success: false }, { status: 403, headers });
    }
    const body = await request.json().catch(() => null);
    if (typeof body?.name !== 'string' || !body.name.trim() || body.name.length > 100) {
        return Response.json({ success: false }, { status: 400, headers });
    }
    return Response.json({ match: await checkNirunName(body.name) }, { headers });
}
