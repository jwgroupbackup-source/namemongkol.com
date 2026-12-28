import assert from 'node:assert/strict';
import { previewAdminApis as legacyApis, previewAdminPages as legacyPages, previewCreditPosts, previewReadQueries } from '../src/lib/previewRoutes.ts';

const previewAdminPages = [...legacyPages, '/admin/analysis-results', '/admin/returning-members', '/admin/reviews',
  '/admin/slips', '/admin/page-traffic', '/admin/search-console'];
const previewAdminApis = [...legacyApis, '/api/admin/analysis-results', '/api/admin/returning-members', '/api/admin/reviews',
  '/api/admin/slips', '/api/admin/page-traffic', '/api/admin/search-console'];

const base = new URL(process.argv[2] || 'http://127.0.0.1:4196');
assert.ok(
  (base.protocol === 'https:' && /^namemongkol-preview\.[a-z0-9-]+\.workers\.dev$/.test(base.hostname)) ||
  (base.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(base.hostname)),
  'Only use the preview or localhost',
);

async function check(path, expected = 200, method = 'GET', options = {}) {
  const result = await fetch(new URL(path, base.origin), {
    redirect: 'manual', method, signal: AbortSignal.timeout(45000), ...options,
  });
  console.log(method, path, result.status);
  assert.equal(result.status, expected);
  assert.match(result.headers.get('x-robots-tag') ?? '', /noindex/);
  const csp = result.headers.get('content-security-policy') ?? '';
  assert.match(csp, /connect-src 'self' blob: data: https:\/\/([a-z0-9-]+)\.supabase\.co wss:\/\/\1\.supabase\.co;/);
  assert.match(csp, /frame-ancestors 'none'/);
  if (path.startsWith('/auth/callback?')) {
    const location = new URL(result.headers.get('location'));
    assert.equal(location.origin, base.origin);
    assert.equal(location.pathname, '/login');
    assert.equal(location.searchParams.get('error'), 'authentication_failed');
    assert.equal(location.searchParams.get('redirect'), '/search?q=test');
    assert.match(result.headers.get('set-cookie') ?? '', /__Host-nm-preview-next=.*Max-Age=0/i);
  } else {
    assert.equal(result.headers.has('set-cookie'), false);
  }
  if (previewAdminPages.includes(path) || previewAdminApis.includes(path) || previewReadQueries.includes(path)
    || path.startsWith('/api/compare-names/reports') || previewCreditPosts.includes(path) || path === '/api/wallpapers/products'
    || /^\/(login|api\/auth\/login|api\/search\/unlock|api\/premium-analysis|auth\/callback)$/.test(path.split('?')[0])) {
    assert.match(result.headers.get('cache-control') ?? '', /private, no-store/);
  }
  if (previewAdminPages.includes(path) && expected === 307) {
    const login = new URL(result.headers.get('location'), base.origin);
    assert.equal(login.origin, base.origin);
    assert.equal(login.pathname, '/login');
    assert.equal(login.searchParams.get('redirect'), path);
  }
  return result.text();
}

// Prove this is the preview origin before testing the login boundary.
assert.match(await check('/robots.txt'), /Disallow: \//);
for (const path of ['/api/og/home.png','/api/og/meaning-กชพร.png','/api/og?variant=article']) {
  const image = await fetch(new URL(path, base.origin), { redirect: 'error', signal: AbortSignal.timeout(30000) });
  assert.equal(image.status, 200);
  assert.match(image.headers.get('content-type') ?? '', /image\/png/);
  const png = Buffer.from(await image.arrayBuffer());
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
}
await check('/api/og/nonexistent-check.png', 404);
for (const path of ['/', '/shop', '/articles', '/search', '/premium-search', '/premium-analysis']) {
  const html = await check(path);
  assert.match(html, /เว็บทดลอง Cloudflare/);
  assert.match(html, /ใช้เครดิตจริงร่วมกับเว็บหลักเมื่อกดยืนยัน/);
  assert.doesNotMatch(html, /เฉพาะบัญชีทดสอบ/);
  assert.doesNotMatch(html, /googletagmanager\.com\/gtm\.js/);
}
const login = await check('/login');
// The form itself hydrates inside Suspense because it reads useSearchParams.
assert.ok(login.includes('เว็บทดลอง Cloudflare') && login.includes('เข้าสู่ระบบ'), 'Missing login shell');
assert.doesNotMatch(login, /ปิดการเข้าสู่ระบบ/);
await check('/auth/callback?error=access_denied', 307, 'GET', {
  headers: { cookie: '__Host-nm-preview-next=%2Fsearch%3Fq%3Dtest' },
});
const headers = { origin: base.origin, 'content-type': 'application/json' };
// No credentials, no call to Supabase Auth. The app must reject the empty form.
const validation = await check('/api/auth/login', 400, 'POST', { headers, body: '{}' });
assert.equal(JSON.parse(validation).code, 'VALIDATION_ERROR');
await check('/api/auth/login', 403, 'POST', { headers: { ...headers, origin: 'https://other.test' } });
await check('/api/auth/login', 403, 'POST', { headers: { origin: base.origin } });
await check('/api/auth/login', 405, 'POST', { headers: { ...headers, 'next-action': 'test' } });
// Never send a valid confirmation or member cookie to a deployed Worker.
const unlock = '/api/search/unlock';
await check(unlock, 405);
await check(unlock, 400, 'POST', { headers, body: '{}' });
await check(unlock, 403, 'POST', { headers: { ...headers, origin: 'https://other.test' }, body: '{}' });
await check(unlock, 405, 'POST', { headers: { ...headers, 'next-action': 'test' } });
await check(unlock, 405, 'PUT', { headers });
const premium = '/api/premium-analysis';
const pricing = JSON.parse(await check('/api/pricing'));
assert.ok(pricing.success && pricing.tiers.length > 0);
assert.equal(JSON.parse(await check(premium, 401)).success, false);
assert.equal(JSON.parse(await check(premium, 401, 'POST', { headers, body: '{}' })).success, false);
assert.equal(JSON.parse(await check(premium, 403, 'POST', { headers: { ...headers, origin: 'https://other.test' } })).success, false);
await check(premium, 403, 'POST', { headers: { origin: base.origin } });
await check(premium, 405, 'POST', { headers: { ...headers, 'next-action': 'test' } });
await check(premium, 405, 'PUT', { headers });
for (const path of previewAdminPages) {
  await check(path, 307);
  await check(path, 403, 'POST');
}
for (const path of previewAdminApis) {
  await check(path, 401);
  await check(path, 403, 'PUT');
}
for (const path of ['/register', '/auth/update-password', '/slip-verification']) await check(path);
for (const path of ['/topup', '/history', '/profile']) await check(path, 307);
for (const path of ['/api/verify-slip', '/api/webhook/stripe', '/api/webhook/line', '/api/analytics/ingest', '/api/analytics/page-view', '/api/member-activity']) {
  await check(path, 403, 'POST', { headers, body: '{}' });
}
await check('/api/public/nicknames?group=ab');
await check('/api/articles/views?slug=monday-girl-names-2569-no-sara');
await check('/api/compare-names/reports?page=1', 401);
await check('/api/public/wallpapers');
const products = JSON.parse(await check('/api/wallpapers/products'));
assert.equal(products.userId, null);
if (base.protocol === 'https:') assert.ok(products.products.length > 0 && products.products.every(p => p.available));
for (const path of previewCreditPosts) {
  const invalidBody = ['/api/credits/debit', '/api/compare-names/compare', '/api/nicknames/unlock', '/api/pet-names/unlock'].includes(path);
  await check(path, invalidBody ? 400 : 401, 'POST', { headers, body: '{}' });
  await check(path, 405, 'PUT', { headers });
}
for (const path of [...previewReadQueries, ...previewCreditPosts]) {
  await check(path, 403, 'POST', { headers: { ...headers, origin: 'https://other.test' }, body: '{}' });
  await check(path, 405, 'POST', { headers: { ...headers, 'next-action': 'test' }, body: '{}' });
}
const query = (path, data, expected = 200) => check(path, expected, 'POST', { headers, body: JSON.stringify(data) });
await query('/api/public/check-nirun', {}, 400);
assert.equal(JSON.parse(await query('/api/public/check-nirun', { name: 'กฉิน' })).match, true);
await query('/api/nicknames/query', { filters: { group: 'ab' } });
if (base.protocol === 'https:') await query('/api/nicknames/query', { filters: { group: 'aplus' } });
await query('/api/pet-names/query', {mode:'search', filters:{petType:'all', gender:'all', traits:[], language:'all',
  style:'all', syllables:'all', initial:'', excludedLetters:'', intents:[]}});
const compare = '/api/compare-names/compare';
const names = ['กมล', 'กานต์', 'อรุณ', 'มาลี'];
const free = JSON.parse(await query(compare, { names: names.slice(0, 2), day:'monday' }));
assert.equal(free.cost, 0);
assert.equal(free.rows.length, 2);
await query(compare, { names, day:'monday' }, 401);
const catalog = JSON.parse(await check('/api/public/premium-names'));
assert.ok(catalog.success && catalog.total > 0 && catalog.total === catalog.data.length);
console.log('Preview verified. Published names:', catalog.total);
