import app from 'vinext/server/fetch-handler';
import { previewCreditPosts, previewReadQueries } from './src/lib/previewRoutes.ts';
export * from 'vinext/server/fetch-handler';

const staging = process.env.NEXT_PUBLIC_CF_STAGING === '1';
const financial = /^\/api\/(?:verify-slip|webhook)(?:\/|$)/i;
const analytics = /^\/api\/(?:analytics|member-activity)(?:\/|$)/i;
const privatePage = /^\/(?:admin|auth|topup|register|login|history|profile|slip-verification)(?:\/|\.|$)/i;
const jsonPosts = new Set(['/api/auth/login', '/api/search/unlock', '/api/premium-analysis', ...previewCreditPosts, ...previewReadQueries]);

function denied(path, status, error) {
  const headers = { 'Cache-Control': 'no-store' };
  return path.startsWith('/api/')
    ? Response.json({ success: false, error }, { status, headers })
    : new Response(error, { status, headers });
}

async function dispatch(request, env, ctx, url) {
  let path;
  try {
    path = decodeURIComponent(url.pathname);
  } catch {
    return denied(url.pathname, 400, 'Invalid URL');
  }
  if (path.includes('\\') || path.includes('//') || path.includes('%') || /[\x00-\x1f]/.test(path)) {
    return denied(path, 400, 'Invalid URL');
  }
  // Keep staging data out of production traffic reports and payment handlers.
  if (staging) {
    if (path === '/robots.txt') return new Response('User-agent: *\nDisallow: /\n', {headers:{'Content-Type':'text/plain'}});
    if (financial.test(path)) return denied(path, 403, 'เว็บทดลองยังไม่รับชำระเงิน');
    if (analytics.test(path)) return denied(path, 403, 'เว็บทดลองไม่บันทึกสถิติเข้าเว็บหลัก');
  } else if (!['www.namemongkol.com', 'namemongkol.com'].includes(url.hostname)) {
    return denied(path, 403, 'Invalid site host');
  }

  const action = request.headers.has('next-action');
  const read = request.method === 'GET' || request.method === 'HEAD';
  if (action && (read || path.startsWith('/api/'))) return denied(path, 405, 'ไม่รองรับคำขอนี้');
  if (!read) {
    // Signed provider callbacks and the independently authenticated cache
    // invalidation endpoint are the only non-browser writers in production.
    const machine = !staging && (/^\/api\/webhook\/(line|stripe)$/.test(path) || path === '/api/admin/revalidate-public-names');
    if (!machine && (request.headers.get('origin') !== url.origin || request.headers.get('sec-fetch-site') === 'cross-site')) {
      return denied(path, 403, 'กรุณาส่งคำขอจากหน้าเว็บไซต์นี้');
    }
    if (jsonPosts.has(path)) {
      if (request.method !== 'POST') return denied(path, 405, 'ไม่รองรับคำขอนี้');
      if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) {
        return denied(path, 403, 'กรุณาส่งข้อมูล JSON');
      }
    }
    if (previewCreditPosts.includes(path)) {
      const limit = path === '/api/analyze-palm' ? 2_000_000 : path === '/api/analyze-aura' ? 8192 : 100_000;
      if (Number(request.headers.get('content-length')) > limit) return denied(path, 413, 'ข้อมูลมีขนาดใหญ่เกินไป');
    }
  }

  // next/og cannot read a local font directory in workerd. Only serve files
  // generated from the checked-out repository at build time.
  const card = path.match(/^\/api\/og\/([a-zA-Z0-9ก-๙._-]+\.png)$/);
  if (card || path === '/api/og' || path.startsWith('/api/og/')) {
    if (!read) return denied(path, 405, 'ไม่รองรับคำขอนี้');
    if (!card && path !== '/api/og') return denied(path, 404, 'ไม่พบภาพ');
    const legacy = new Map([['article', 'articles'], ['about', 'about'], ['phone', 'phone-analysis'],
      ['analysis', 'name-analysis'], ['celebrity', 'celebrity-names']]);
    const file = card?.[1] ?? (legacy.get(url.searchParams.get('variant')) ?? 'default') + '.png';
    const asset = await env.ASSETS.fetch(new Request(new URL('/share-cards/' + file, url.origin), { method: request.method }));
    if (!asset.ok || !asset.headers.get('content-type')?.includes('image/png')) return denied(path, 404, 'ไม่พบภาพ');
    const response = new Response(asset.body, asset);
    response.headers.set('Cache-Control', path === '/api/og' ? 'no-store' : 'public, max-age=3600, s-maxage=86400');
    return response;
  }

  // Preserve the authenticated request. Vinext runs src/proxy.ts and the
  // route's own role/session checks, including on RSC navigation.
  return app.fetch(request, env, ctx);
}

const worker = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const result = await dispatch(request, env, ctx, url);
    const response = new Response(result.body, result);
    if (privatePage.test(url.pathname) || request.headers.has('authorization') ||
        response.headers.has('Set-Cookie') || !['GET', 'HEAD'].includes(request.method) ||
        /^\/api\/(?!public\/|og\/|articles\/views$|pricing$|live-stats$)/i.test(url.pathname)) {
      response.headers.set('Cache-Control', 'private, no-store');
      response.headers.delete('CDN-Cache-Control');
      response.headers.delete('Vercel-CDN-Cache-Control');
      response.headers.set('Referrer-Policy', 'same-origin');
    }
    if (staging) {
      response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
      const project = (process.env.NEXT_PUBLIC_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
      const sources = /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(project)
        ? ' ' + project + ' ' + project.replace('https:', 'wss:') : '';
      response.headers.set('Content-Security-Policy', "connect-src 'self' blob: data:" + sources + "; frame-ancestors 'none'");
    }
    return response;
  },
};
export default worker;
