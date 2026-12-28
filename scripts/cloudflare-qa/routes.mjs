import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
// Local staging and workers.dev can share the live database. Only exercise
// reviewed GETs anonymously. Never send an event, purchase, upload or webhook.
const remote = process.argv.includes('--remote');
const base = remote ? 'https://namemongkol-preview.nattee-pao.workers.dev' : 'http://127.0.0.1:4196';
const probe = path => {
  const target = new URL(path, base);
  if (target.origin !== base || /^\/api\/webhook(?:\/|$)/i.test(target.pathname)) throw Error('Unsafe audit target');
  return fetch(target, { method: 'GET', credentials: 'omit', redirect: 'manual', signal: AbortSignal.timeout(30000) });
};
const robots = await probe('/robots.txt');
if (!robots.headers.get('x-robots-tag')?.includes('noindex') || !(await robots.text()).includes('Disallow: /')) {
  throw Error('Expected the isolated preview');
}

const rows = ['# ผลตรวจเส้นทางแบบผู้เยี่ยมชม ' + (remote ? 'บน Worker ทดลอง' : 'บนเครื่อง'),
  '', 'ตรวจเมื่อ ' + new Date().toISOString() + ' • คอลัมน์เวลารวมการอ่านข้อมูลหนึ่งคำขอ หน่วยมิลลิวินาที',
  '', 'ตรวจเฉพาะ GET แบบไม่เข้าสู่ระบบ ไม่ส่งคำขอเขียนข้อมูลหรือเรียกเว็บฮุก ทั้งในเครื่องและบน Worker',
  '', 'สถานะ 401/403/405 ที่ตรงกับกฎยืนยันการปฏิเสธคำขอ ส่วน 307 ต้องกลับไปหน้าเข้าสู่ระบบบนเว็บไซต์เดียวกัน ยังไม่ได้ยืนยันสิทธิ์หลังล็อกอินหรือการทำรายการจริง',
  '', '| กลุ่ม | วิธี | เส้นทาง | คาด | ได้ | ms | ผล |', '|---|---|---|---|---|---|---|'];
const params = {
  '/api/public/nicknames': '?group=ab', '/api/public/name-suggestions': '?q=กม',
  '/api/articles/views': '?slug=monday-girl-names-2569-no-sara',
  '/auth/callback': '?error=access_denied', '/api/compare-names/reports': '?page=1',
};
const publicReads = new Set([
  '/api/articles/views', '/api/live-stats', '/api/og', '/api/og/[card]', '/api/pricing',
  '/api/public/compare-names-views', '/api/public/home-sections', '/api/public/name-initials/[letter]',
  '/api/public/name-suggestions', '/api/public/names', '/api/public/nicknames', '/api/public/popular-names',
  '/api/public/premium-names', '/api/public/stats', '/api/public/wallpapers', '/api/wallpapers/products',
  '/image-sitemap.xml', '/sitemap.xml', '/', '/login', '/search', '/premium-analysis', '/premium-search',
  '/articles', '/shop', '/compare-names', '/wallpapers', '/register', '/auth/update-password', '/slip-verification',
]);
const blocked = ['/api/analytics/ingest', '/api/analytics/page-view', '/api/member-activity', '/api/verify-slip'];
function expected(path, method) {
  if (blocked.includes(path) || path.startsWith('/api/webhook/')) return 403;
  if (method !== 'GET') return null;
  if (/^\/admin(?:[/.]|$)/.test(path) || ['/auth/callback','/history','/topup','/profile'].includes(path)) return 307;
  if (path.startsWith('/api/admin/') || path.startsWith('/api/compare-names/reports') || path === '/api/premium-analysis') return 401;
  if (path === '/api/auth/login') return 405;
  if (publicReads.has(path)) return 200;
  throw Error('Review this new GET route before probing it: ' + path);
}
let failed = 0, total = 0, skipped = 0;
async function record(group, path, method = 'GET') {
  const target = path.replace('[id]','11111111-1111-4111-8111-111111111111').replace('[letter]', 'ก')
    .replace('[card]', 'home.png').replace('[slug]', 'monday-girl-names-2569-no-sara');
  const goal = expected(path, method);
  const start = performance.now();
  let code = 'error', ok = false;
  if (method !== 'GET' || path.startsWith('/api/webhook/')) {
    skipped++;
    rows.push('| '+ [group, method, path, goal ?? '—', '—', '—', 'ข้าม ไม่ส่งคำขอ'].join(' | ') + ' |');
    return;
  }
  try {
    const res = await probe(target + (params[path] || ''));
    code = res.status;
    const body = await res.arrayBuffer();
    ok = code === goal && res.headers.get('x-robots-tag')?.includes('noindex');
    if (goal === 307) {
      const login = new URL(res.headers.get('location'), base);
      ok &&= login.origin === base && login.pathname === '/login';
      if (path !== '/auth/callback') ok &&= login.searchParams.get('redirect') === target.replace(/\.rsc$/, '');
      else ok &&= login.searchParams.get('error') === 'authentication_failed';
    }
    if ([401, 403, 307].includes(goal)) ok &&= res.headers.get('cache-control')?.includes('private, no-store');
    if (code === 200 && path.startsWith('/api/og')) ok &&= res.headers.get('content-type')?.includes('image/png') &&
      Buffer.from(body).toString('hex',0,8) === '89504e470d0a1a0a';
    else if (code === 200 && path.startsWith('/api/')) {
      const data = JSON.parse(new TextDecoder().decode(body));
      ok &&= data.success !== false;
    }
  } catch { ok = false; }
  total++;
  if (!ok) { failed++; console.log('CHECK', method, path, goal, code); }
  rows.push('| ' + [group, method, path, goal, code, Math.round(performance.now()-start), ok ? 'ตรงตามกฎ' : 'ต้องตรวจ'].join(' | ') + ' |');
}
const files = readdirSync('src/app', { recursive: true }).map(f => f.replaceAll('\\','/')).sort();
for (const file of files) {
  if (file.startsWith('admin/') && file.endsWith('/page.tsx')) await record('แอดมิน','/'+file.slice(0,-9));
  if (!file.endsWith('/route.ts')) continue;
  const source = readFileSync('src/app/'+file,'utf8');
  const methods = [...source.matchAll(/^export\s+(?:(?:async\s+)?function\s+|const\s+|\{\s*)(GET|POST|PATCH|PUT|DELETE|HEAD|OPTIONS)\b/gm)].map(m => m[1]);
  if (!methods.length) throw Error('No methods found in '+file);
  for (const method of methods) await record(file.startsWith('api/') ? 'API' : 'เว็บ', '/'+file.slice(0,-9),method);
}
for (const path of ['/','/login','/search','/premium-analysis','/premium-search','/articles','/shop','/compare-names','/wallpapers',
  '/register','/history','/topup','/profile','/auth/update-password','/slip-verification','/sitemap.xml']) await record('เว็บ', path);
for (const path of blocked) await record('ข้อจำกัดเว็บทดลอง', path);
for (const path of ['/admin.rsc', '/admin/users.rsc', '/admin/returning-members.rsc']) await record('แอดมิน RSC', path);
rows.push('', `ตรวจ GET ${total} รายการ ไม่ตรงตามกฎ ${failed} รายการ ข้าม ${skipped} รายการ`,
  '', '## Server Actions', '', 'แสดงรายชื่อจากซอร์สโค้ดเท่านั้น ไม่เรียกใช้งานในการตรวจครั้งนี้', '');
for (const f of files.filter(f=>f.startsWith('actions/') && f.endsWith('.ts'))) {
  const source = readFileSync('src/app/'+f,'utf8');
  if (!source.includes('use server')) continue;
  for (const m of source.matchAll(/^export async function (\w+)/gm)) rows.push('- '+f+' • '+m[1]);
}
writeFileSync('docs/cloudflare-routes-'+(remote ? 'worker' : 'local')+'.md', rows.join('\n')+'\n');
console.log({total, failed, skipped});
if (failed) process.exitCode = 1;
