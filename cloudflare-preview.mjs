// Limit purchases to the two explicitly confirmed name services.
import app from 'vinext/server/fetch-handler';
export * from 'vinext/server/fetch-handler';

const allowedApi = new Set([
  '/api/live-stats', '/api/public/stats', '/api/public/home-sections',
  '/api/public/compare-names-views', '/api/public/names', '/api/public/name-suggestions',
  '/api/public/popular-names', '/api/public/premium-names', '/api/pricing',
]);
const restricted = /^\/(admin|auth|topup|register|history|profile|slip-verification|dev-pricing-demo)(\/|\.rsc$|$)/i;
const adminReads = new Set([
  '/admin/settings', '/admin/settings.rsc', '/admin/users', '/admin/users.rsc',
  '/api/admin/users', '/api/admin/preview-settings',
]);

function previewResponse(body, status) {
  return new Response(body, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
}

async function dispatch(request, env, ctx, url) {
  const login = url.pathname === '/api/auth/login' && request.method === 'POST';
  const unlock = url.pathname === '/api/search/unlock' && request.method === 'POST';
  const premium = url.pathname === '/api/premium-analysis';
  const allowedPost = login || unlock || (premium && request.method === 'POST');
  const callback = url.pathname === '/auth/callback' && request.method === 'GET';
  const adminRead = adminReads.has(url.pathname);
  if (premium && (!['GET', 'POST'].includes(request.method) || request.headers.has('next-action'))) {
    return Response.json({ success: false, error: 'ไม่รองรับคำขอนี้' }, { status: 405 });
  }
  if ((!allowedPost && !['GET', 'HEAD'].includes(request.method)) || request.headers.has('next-action')) {
    return previewResponse('Action disabled on preview', 405);
  }
  if (allowedPost && (request.headers.get('origin') !== url.origin ||
      !/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? ''))) {
    return Response.json({ success: false, error: 'กรุณาส่งคำขอจากหน้าเว็บไซต์นี้' }, { status: 403 });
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
  if (!allowedPost && !adminRead && !premium && /^\/api(\/|$)/i.test(path) && !allowedApi.has(path) && !/^\/api\/public\/name-initials\/[ก-ฮ]$/.test(path)
      && !/^\/api\/og\/[a-zA-Z0-9ก-๙._-]+\.png$/.test(path)) {
    return previewResponse('API disabled on preview', 403);
  }
  const input = new Request(request);
  if (!callback && !adminRead && !unlock && !premium) input.headers.delete('cookie');
  input.headers.delete('authorization');
  return app.fetch(input, env, ctx);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const result = await dispatch(request, env, ctx, url);
    const response = new Response(result.body, result);
    const adminRead = adminReads.has(url.pathname);
    const sessionRead = request.method === 'GET' && (adminRead || url.pathname === '/auth/callback');
    const unlock = request.method === 'POST' && url.pathname === '/api/search/unlock';
    const premium = url.pathname === '/api/premium-analysis';
    if (!sessionRead && !unlock && !premium) response.headers.delete('Set-Cookie');
    if (premium || adminRead || ['/login', '/login.rsc', '/api/auth/login', '/auth/callback', '/api/search/unlock'].includes(url.pathname)) {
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
