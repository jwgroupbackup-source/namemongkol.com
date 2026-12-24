// Preview only. Never expose auth, payments, admin APIs or Server Actions.
import app from 'vinext/server/fetch-handler';
export * from 'vinext/server/fetch-handler';

const allowedApi = new Set([
  '/api/live-stats', '/api/public/stats', '/api/public/home-sections',
  '/api/public/compare-names-views', '/api/public/names', '/api/public/name-suggestions',
  '/api/public/popular-names', '/api/public/premium-names',
]);
const restricted = /^\/(admin|auth|topup|login|register|history|profile|slip-verification|dev-pricing-demo)(\/|$)/i;

function previewResponse(body, status) {
  return new Response(body, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
}

async function dispatch(request, env, ctx) {
  if (!['GET', 'HEAD'].includes(request.method) || request.headers.has('next-action')) {
    return previewResponse('Cloudflare preview is read-only', 405);
  }
  let path;
  try {
    path = decodeURIComponent(new URL(request.url).pathname);
  } catch {
    return previewResponse('Invalid URL', 400);
  }
  if (path === '/robots.txt') return previewResponse('User-agent: *\nDisallow: /\n', 200);
  if (path.includes('\\') || path.includes('..') || path.includes('//') || path.includes('%') || restricted.test(path)) {
    return previewResponse('เว็บทดลองสำหรับดูข้อมูลเท่านั้น ปิดการเข้าสู่ระบบและการทำรายการ', 403);
  }
  if (/^\/api(\/|$)/i.test(path) && !allowedApi.has(path) && !/^\/api\/public\/name-initials\/[ก-ฮ]$/.test(path)
      && !/^\/api\/og\/[a-zA-Z0-9ก-๙._-]+\.png$/.test(path)) {
    return previewResponse('API disabled on preview', 403);
  }
  const input = new Request(request);
  input.headers.delete('cookie');
  input.headers.delete('authorization');
  return app.fetch(input, env, ctx);
}

export default {
  async fetch(request, env, ctx) {
    const result = await dispatch(request, env, ctx);
    const response = new Response(result.body, result);
    response.headers.delete('Set-Cookie');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    // No direct browser connections to production Supabase or external trackers.
    response.headers.set('Content-Security-Policy', "connect-src 'self'; form-action 'self'; frame-ancestors 'none'");
    return response;
  },
};
