import assert from 'node:assert/strict';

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
  assert.match(csp, /connect-src 'self' https:\/\/[a-z0-9-]+\.supabase\.co\/auth\/v1\/user /);
  assert.doesNotMatch(csp, /\/rpc\/|\.supabase\.co(?:[ ;]|\/rest\/v1\/[ ;])/);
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
  if (/^\/(login|api\/auth\/login|api\/search\/unlock|api\/premium-analysis|auth\/callback|admin\/(users|settings)|api\/admin\/(users|preview-settings))$/.test(path.split('?')[0])) {
    assert.match(result.headers.get('cache-control') ?? '', /private, no-store/);
  }
  if (path.startsWith('/admin/') && expected === 307) {
    const login = new URL(result.headers.get('location'), base.origin);
    assert.equal(login.origin, base.origin);
    assert.equal(login.pathname, '/login');
    assert.equal(login.searchParams.get('redirect'), path);
  }
  return result.text();
}

// Prove this is the preview origin before testing the login boundary.
assert.match(await check('/robots.txt'), /Disallow: \//);
for (const path of ['/', '/shop', '/articles', '/search', '/premium-search', '/premium-analysis']) {
  const html = await check(path);
  assert.match(html, /เว็บทดลอง Cloudflare/);
  assert.doesNotMatch(html, /googletagmanager\.com\/gtm\.js/);
}
const login = await check('/login');
// The form itself hydrates inside Suspense because it reads useSearchParams.
assert.ok(login.includes('เว็บทดลอง Cloudflare') && login.includes('เข้าสู่ระบบ'), 'Missing login shell');
assert.doesNotMatch(login, /ปิดการเข้าสู่ระบบ|ลืมรหัสผ่าน\?/);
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
await check(unlock, 403);
await check(unlock, 400, 'POST', { headers, body: '{}' });
await check(unlock, 403, 'POST', { headers: { ...headers, origin: 'https://other.test' }, body: '{}' });
await check(unlock, 405, 'POST', { headers: { ...headers, 'next-action': 'test' } });
await check(unlock, 405, 'PUT');
await check('/api/search/other', 405, 'POST', { headers });
const premium = '/api/premium-analysis';
const pricing = JSON.parse(await check('/api/pricing'));
assert.ok(pricing.success && pricing.tiers.length > 0);
assert.equal(JSON.parse(await check(premium, 401)).success, false);
assert.equal(JSON.parse(await check(premium, 401, 'POST', { headers, body: '{}' })).success, false);
assert.equal(JSON.parse(await check(premium, 403, 'POST', { headers: { ...headers, origin: 'https://other.test' } })).success, false);
await check(premium, 403, 'POST', { headers: { origin: base.origin } });
await check(premium, 405, 'POST', { headers: { ...headers, 'next-action': 'test' } });
await check(premium, 405, 'PUT');
await check('/api/premium-analysis/other', 405, 'POST', { headers });
for (const path of ['/admin/users', '/admin/settings']) {
  await check(path, 307);
  await check(path, 405, 'POST');
}
for (const path of ['/api/admin/users', '/api/admin/preview-settings']) {
  await check(path, 401);
  await check(path, 405, 'PUT');
}
for (const path of ['/register', '/auth/update-password', '/topup', '/admin', '/admin/articles', '/api/admin/names', '/slip-verification']) {
  await check(path, 403);
}
for (const path of ['/api/auth/register', '/api/verify-slip', '/api/webhook/stripe', '/api/analytics/ingest', '/']) {
  await check(path, 405, 'POST');
}
const catalog = JSON.parse(await check('/api/public/premium-names'));
assert.ok(catalog.success && catalog.total > 0 && catalog.total === catalog.data.length);
console.log('Preview verified. Published names:', catalog.total);
