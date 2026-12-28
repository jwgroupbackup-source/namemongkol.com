import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { previewAdminApis, previewAdminPages } from '../../src/lib/previewRoutes.ts';

// No credentials, no complete purchases and no real webhook payloads.
// Probe writes only on loopback. On the remote preview, stick to reads.
const remote = process.argv.includes('--remote');
const base = remote ? 'https://namemongkol-preview.nattee-pao.workers.dev' : 'http://127.0.0.1:4196';
const probe = (path, method = 'GET', json = {}) => fetch(base + path, {
  method, redirect: 'manual', signal: AbortSignal.timeout(30000),
  ...(method === 'GET' ? {} : { headers: { origin: base, 'content-type': 'application/json' }, body: JSON.stringify(json) }),
});
const robots = await probe('/robots.txt');
if (!robots.headers.get('x-robots-tag')?.includes('noindex') || !(await robots.text()).includes('Disallow: /')) {
  throw Error('Expected the isolated preview');
}

const rows = ['# ผลตรวจเส้นทางแบบผู้เยี่ยมชม ' + (remote ? 'บน Worker ทดลอง' : 'บนเครื่อง'),
  '', 'ตรวจเมื่อ ' + new Date().toISOString() + ' • คอลัมน์เวลารวมการอ่านข้อมูลหนึ่งคำขอ หน่วยมิลลิวินาที',
  '', 'ตรวจสิทธิ์และสถานะ HTTP ก่อนล็อกอิน 401/403/405 ที่ตรงกับกฎแสดงว่าการป้องกันทำงาน ยังต้องตรวจการใช้งานจริงเมื่อเปิดบริการ ส่วน 307 ต้องกลับไปหน้าเข้าสู่ระบบ',
  '', '| กลุ่ม | วิธี | เส้นทาง | คาด | ได้ | ms | ผล |', '|---|---|---|---|---|---|---|'];
const params = {
  '/api/public/nicknames': '?group=ab', '/api/public/name-suggestions': '?q=กม',
  '/api/articles/views': '?slug=monday-girl-names-2569-no-sara',
  '/auth/callback': '?error=access_denied', '/api/compare-names/reports': '?page=1',
};
const freeQueries = {
  '/api/compare-names/compare': { names: ['กมล','อรุณ'], day: 'monday' },
  '/api/public/check-nirun': { name: 'กฉิน' },
  '/api/nicknames/query': { filters: { group: 'ab' } },
  '/api/pet-names/query': { mode: 'search', filters: { petType: 'all', gender: 'all', traits: [], language: 'all',
    style: 'all', syllables: 'all', initial: '', excludedLetters: '', intents: [] } },
};
function expected(path, method) {
  if (method !== 'GET') {
    if (method !== 'POST') return 405;
    if (path in freeQueries) return 200;
    if (['/api/auth/login','/api/search/unlock','/api/credits/debit','/api/nicknames/unlock','/api/pet-names/unlock'].includes(path)) return 400;
    if (['/api/premium-analysis','/api/compare-names/reports','/api/wallpapers/download','/api/analyze-aura',
      '/api/analyze-palm','/api/analyze-phone-ai'].includes(path)) return 401;
    return 405;
  }
  if (previewAdminPages.includes(path) || path === '/auth/callback') return 307;
  if (previewAdminApis.includes(path) || path.startsWith('/api/compare-names/reports') || path === '/api/premium-analysis') return 401;
  if (path.startsWith('/admin') || path.startsWith('/api/admin/') || [
    '/api/auth/login','/api/wallpapers/download',
    '/register','/history','/topup','/profile','/auth/update-password','/slip-verification',
  ].includes(path)) return 403;
  return 200;
}
let failed = 0, total = 0;
async function record(group, path, method = 'GET') {
  const target = path.replace('[id]','11111111-1111-4111-8111-111111111111').replace('[letter]', 'ก').replace('[card]', 'home.png');
  const goal = expected(path, method);
  const start = performance.now();
  let code = 'error', ok = false;
  if (remote && method !== 'GET') {
    rows.push('| '+ [group, method, path, goal, '—', '—', 'ดูผลในเครื่อง'].join(' | ') + ' |');
    return;
  }
  try {
    const res = await probe(target + (params[path] || ''), method, freeQueries[path]);
    code = res.status;
    const body = await res.arrayBuffer();
    ok = code === goal && res.headers.get('x-robots-tag')?.includes('noindex');
    if (goal === 307) ok &&= new URL(res.headers.get('location'),base).pathname === '/login';
    if (goal === 401 || goal === 307) ok &&= res.headers.get('cache-control')?.includes('private, no-store');
    if (code === 200 && path.startsWith('/api/og')) ok &&= res.headers.get('content-type')?.includes('image/png') &&
      Buffer.from(body).toString('hex',0,8) === '89504e470d0a1a0a';
    else if (code === 200 && path.startsWith('/api/')) {
      const data = JSON.parse(new TextDecoder().decode(body));
      ok &&= data.success !== false && (path !== '/api/public/check-nirun' || data.match === true);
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
rows.push('', '## Server Actions', '', 'Worker ทดลองปิด Next-Action ทั้งหมด ทดสอบการปฏิเสธแยกในชุด smoke test', '');
for (const f of files.filter(f=>f.startsWith('actions/') && f.endsWith('.ts'))) {
  const source = readFileSync('src/app/'+f,'utf8');
  if (!source.includes('use server')) continue;
  for (const m of source.matchAll(/^export async function (\w+)/gm)) rows.push('- '+f+' • '+m[1]);
}
writeFileSync('docs/cloudflare-routes-'+(remote ? 'worker' : 'local')+'.md', rows.join('\n')+'\n');
console.log({total, failed});
if (failed) process.exitCode = 1;
