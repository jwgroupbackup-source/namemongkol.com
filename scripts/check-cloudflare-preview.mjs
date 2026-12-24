import assert from 'node:assert/strict';

const base = new URL(process.argv[2] || 'http://127.0.0.1:4196');
assert.ok(
  (base.protocol === 'https:' && /^namemongkol-preview\.[a-z0-9-]+\.workers\.dev$/.test(base.hostname)) ||
  (base.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(base.hostname)),
  'Only use the read-only preview or localhost',
);

async function check(path, expected = 200, method = 'GET') {
  const result = await fetch(new URL(path, base.origin), {
    redirect: 'manual', method, signal: AbortSignal.timeout(45000),
  });
  console.log(method, path, result.status);
  assert.equal(result.status, expected);
  assert.match(result.headers.get('x-robots-tag') ?? '', /noindex/);
  assert.equal(result.headers.has('set-cookie'), false);
  assert.match(result.headers.get('content-security-policy') ?? '', /connect-src 'self';/);
  return result.text();
}

// Prove this is the preview origin before exercising the read-only boundary.
assert.match(await check('/robots.txt'), /Disallow: \//);
for (const path of ['/', '/shop', '/articles', '/search', '/premium-search']) {
  const html = await check(path);
  assert.match(html, /เว็บทดลอง Cloudflare/);
  assert.doesNotMatch(html, /googletagmanager\.com\/gtm\.js/);
}
for (const path of ['/login', '/topup', '/admin', '/api/admin/names', '/slip-verification']) {
  await check(path, 403);
}
for (const path of ['/api/verify-slip', '/api/webhook/stripe', '/api/analytics/ingest', '/']) {
  await check(path, 405, 'POST');
}
const catalog = JSON.parse(await check('/api/public/premium-names'));
assert.ok(catalog.success && catalog.total > 0 && catalog.total === catalog.data.length);
console.log('Preview verified. Published names:', catalog.total);
