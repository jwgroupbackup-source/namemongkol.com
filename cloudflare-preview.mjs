// Keep credit purchases on exact member routes. No wildcard writes or Server Actions.
import app from 'vinext/server/fetch-handler';
import { previewAdminRead, previewCreditPosts, previewReadQueries, previewReportRead } from './src/lib/previewRoutes.ts';
export * from 'vinext/server/fetch-handler';

const allowedApi = new Set([
  '/api/live-stats', '/api/public/stats', '/api/public/home-sections',
  '/api/public/compare-names-views', '/api/public/names', '/api/public/name-suggestions',
  '/api/public/popular-names', '/api/public/premium-names', '/api/pricing',
  '/api/articles/views', '/api/public/nicknames', '/api/public/wallpapers',
]);
const restricted = /^\/(admin|auth|topup|register|history|profile|slip-verification|dev-pricing-demo)(\/|\.rsc$|$)/i;
const privatePath = path => previewAdminRead(path) || previewReportRead(path)
  || previewReadQueries.includes(path) || previewCreditPosts.includes(path) || path === '/api/wallpapers/products'
  || ['/login', '/login.rsc', '/api/auth/login', '/auth/callback', '/api/search/unlock', '/api/premium-analysis'].includes(path);

function denied(request, status, error) {
  return new URL(request.url).pathname.startsWith('/api/')
    ? Response.json({ success: false, error }, { status, headers: { 'Cache-Control': 'no-store' } })
    : previewResponse(error, status);
}

function previewResponse(body, status) {
  return new Response(body, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
}

async function dispatch(request, env, ctx, url) {
  const login = url.pathname === '/api/auth/login' && request.method === 'POST';
  const unlock = url.pathname === '/api/search/unlock' && request.method === 'POST';
  const premium = url.pathname === '/api/premium-analysis';
  const query = request.method === 'POST' && previewReadQueries.includes(url.pathname);
  const purchase = request.method === 'POST' && previewCreditPosts.includes(url.pathname);
  const products = url.pathname === '/api/wallpapers/products' && request.method === 'GET';
  const report = previewReportRead(url.pathname);
  const allowedPost = login || unlock || query || purchase || (premium && request.method === 'POST');
  const callback = url.pathname === '/auth/callback' && request.method === 'GET';
  const adminRead = previewAdminRead(url.pathname);
  if (premium && (!['GET', 'POST'].includes(request.method) || request.headers.has('next-action'))) {
    return Response.json({ success: false, error: 'ไม่รองรับคำขอนี้' }, { status: 405 });
  }
  if ((!allowedPost && !['GET', 'HEAD'].includes(request.method)) || request.headers.has('next-action')) {
    return denied(request, 405, 'ยังไม่เปิดให้ทำรายการนี้บนเว็บทดลอง');
  }
  if (allowedPost && (request.headers.get('origin') !== url.origin ||
      !/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? ''))) {
    return Response.json({ success: false, error: 'กรุณาส่งคำขอจากหน้าเว็บไซต์นี้' }, { status: 403 });
  }
  if (purchase) {
    const limit = url.pathname === '/api/analyze-palm' ? 2_000_000
      : url.pathname === '/api/analyze-aura' ? 8192 : 100_000;
    if (Number(request.headers.get('content-length')) > limit) return denied(request, 413, 'ข้อมูลมีขนาดใหญ่เกินไป');
  }
  let path;
  try {
    path = decodeURIComponent(url.pathname);
  } catch {
    return previewResponse('Invalid URL', 400);
  }
  if (path === '/robots.txt') return previewResponse('User-agent: *\nDisallow: /\n', 200);
  if (path.includes('\\') || path.includes('..') || path.includes('//') || path.includes('%') || (!callback && !adminRead && restricted.test(path))) {
    return previewResponse('หน้านี้ยังไม่เปิดให้ใช้งานบนเว็บทดลอง', 403);
  }
  // Never run next/og or read fonts from the Worker filesystem. Serve only
  // files generated in this build. Legacy titles use a generic category card.
  const card = path.match(/^\/api\/og\/([a-zA-Z0-9ก-๙._-]+\.png)$/);
  if (card || path === '/api/og') {
    const legacy = new Map([['article', 'articles'], ['about', 'about'], ['phone', 'phone-analysis'],
      ['analysis', 'name-analysis'], ['celebrity', 'celebrity-names']]);
    const file = card?.[1] ?? (legacy.get(url.searchParams.get('variant')) ?? 'default') + '.png';
    const assetUrl = new URL('/share-cards/' + file, url.origin);
    const asset = await env.ASSETS.fetch(new Request(assetUrl, { method: request.method }));
    if (!asset.ok || !asset.headers.get('content-type')?.includes('image/png')) return denied(request, 404, 'ไม่พบภาพ');
    const response = new Response(asset.body, asset);
    response.headers.set('Cache-Control', path === '/api/og' ? 'no-store' : 'public, max-age=3600, s-maxage=86400');
    return response;
  }
  if (!allowedPost && !adminRead && !premium && !report && !products && /^\/api(\/|$)/i.test(path) && !allowedApi.has(path) && !/^\/api\/public\/name-initials\/[ก-ฮ]$/.test(path)) {
    return denied(request, 403, 'ยังไม่เปิดให้ใช้งานส่วนนี้บนเว็บทดลอง');
  }
  const input = new Request(request);
  const memberQuery = query && url.pathname !== '/api/public/check-nirun';
  if (!callback && !adminRead && !unlock && !premium && !report && !memberQuery && !purchase && !products) input.headers.delete('cookie');
  input.headers.delete('authorization');
  return app.fetch(input, env, ctx);
}

const previewWorker = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const result = await dispatch(request, env, ctx, url);
    const response = new Response(result.body, result);
    const session = privatePath(url.pathname);
    if (!session || ['/login', '/login.rsc', '/api/auth/login'].includes(url.pathname)) response.headers.delete('Set-Cookie');
    if (session) {
      response.headers.set('Cache-Control', 'private, no-store');
      response.headers.set('Referrer-Policy', 'same-origin');
    }
    response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    const project = (process.env.NEXT_PUBLIC_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
    const sources = /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(project)
      ? ['/auth/v1/user', '/auth/v1/token', '/auth/v1/logout', '/rest/v1/user_profiles'].map(path => ' ' + project + path).join('')
      : '';
    response.headers.set('Content-Security-Policy', `connect-src 'self'${sources}; form-action 'self'; frame-ancestors 'none'`);
    return response;
  },
};
export default previewWorker;
