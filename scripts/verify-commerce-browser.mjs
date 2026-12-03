import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: '.env.local', quiet: true });
const require = createRequire(import.meta.url);
const { chromium } = require(path.resolve('scratch/growth-test-deps/node_modules/playwright'));
const base = process.env.COMMERCE_QA_URL || 'http://127.0.0.1:3165';
const privateDir = path.resolve('.local/commerce-qa'), outputDir = path.resolve('scratch/growth-qa');
const stateFile = path.join(privateDir, 'state.json');
const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
let state = null, browser;
async function saveState() { await writeFile(stateFile, JSON.stringify(state)); }
function checked(result) { if (result.error) throw new Error(result.error.message); return result.data; }
async function profile() { return checked(await service.from('user_profiles').select('role,tier,credits,welcome_credits,is_test').eq('id', state.userId).single()); }
async function cleanup() {
    if (!state) { try { state = JSON.parse(await readFile(stateFile, 'utf8')); } catch { return; } }
    const user = checked(await service.auth.admin.getUserById(state.userId)).user;
    assert.equal(user?.app_metadata?.commerce_qa, true, 'Refuse to clean any account without the private QA marker');
    assert.equal(user.email, state.email, 'QA account identity must match');
    for (const id of state.draftIds) {
        checked(await service.from('user_action_events').delete().contains('metadata', { draft_id: id, is_test: true }));
        checked(await service.from('premium_analysis_drafts').delete().eq('id', id).eq('is_test', true));
    }
    for (const table of ['user_action_events','paid_service_results','analysis_history','comparison_reports','comparison_access','credit_transactions','slips','payment_history','topup_orders','member_activity_days']) checked(await service.from(table).delete().eq('user_id', state.userId));
    const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
    const signed = await anon.auth.signInWithPassword({ email: state.email, password: state.password });
    if (signed.data.session) checked(await service.auth.admin.signOut(signed.data.session.access_token, 'global'));
    checked(await service.auth.admin.deleteUser(state.userId));
    await rm(stateFile);
    console.log('Removed the marked QA account, sessions and its test rows.');
}

await mkdir(privateDir, { recursive: true });
await mkdir(outputDir, { recursive: true });
if (process.argv.includes('--cleanup-only')) { await cleanup(); process.exit(0); }
try { await readFile(stateFile); throw new Error('A QA state already exists. Run --cleanup-only before starting a new verification.'); }
catch (error) { if (error.code !== 'ENOENT') throw error; }

const errors = [], evidence = { viewports: [], checks: [] };
try {
    const password = `Qa1!${randomBytes(24).toString('base64url')}`;
    const email = `codex-commerce-${randomUUID()}@example.com`;
    const created = checked(await service.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { commerce_qa: true }, user_metadata: { first_name: 'ทดสอบระบบ', last_name: 'Codex' } }));
    state = { userId: created.user.id, email, password, draftIds: [] };
    await saveState();
    console.log('Created an isolated, marked QA account.');
    checked(await service.from('user_profiles').update({ is_test: true, credits: 0, welcome_credits: 0, welcome_credits_granted_at: new Date(Date.now() - 31 * 86_400_000).toISOString(), tier: 'free' }).eq('id', state.userId));
    assert.deepEqual(await profile(), { role: 'user', tier: 'free', credits: 0, welcome_credits: 0, is_test: true });
    browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'th-TH', reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(45_000);

    await page.goto(`${base}/premium-analysis?intent=baby&day=monday&gender=female`, { waitUntil: 'networkidle' });
    await page.getByLabel('นามสกุลของลูก', { exact: true }).fill('ใจดี');
    const previewResponse = page.waitForResponse(response => response.url().endsWith('/api/premium-analysis/preview') && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'ดูตัวอย่างชื่อฟรี 3 ชื่อ', exact: true }).click();
    const previewHttp = await previewResponse, preview = await previewHttp.json();
    assert.equal(previewHttp.status(), 200, JSON.stringify(preview));
    assert.equal(preview.preview.length, 3); assert.ok(preview.total > 3);
    assert.equal(preview.results, undefined);
    state.draftIds.push(preview.draftId); await saveState();
    await page.locator('#name-preview').waitFor({ state: 'visible' });
    await page.screenshot({ path: path.join(outputDir, 'desktop-preview.png'), fullPage: true, animations: 'disabled' });
    evidence.checks.push('Guest sees exactly three personalized names; full result is absent from preview response.');
    for (const [name, width, height] of [['mobile',375,812],['tablet',768,1024],['desktop',1440,1000]]) {
        await page.setViewportSize({ width, height });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${name}: horizontal overflow`);
        if (width < 1024) assert.ok(await page.locator('main').first().evaluate(element => element.getBoundingClientRect().width >= window.innerWidth - 48), `${name}: content squeezed by the site shell`);
        await page.screenshot({ path: path.join(outputDir, `${name}-preview.png`), fullPage: true, animations: 'disabled' });
        evidence.viewports.push({ name, width, height, horizontalOverflow: false });
    }
    await page.getByRole('button', { name: 'เลือกแพ็กเริ่ม 249 บาท', exact: true }).click();
    await page.waitForURL('**/login?**');
    await page.locator('input[type="email"]').fill(email);
    await page.locator('input[type="password"]').fill(password);
    await page.getByText('ฉันได้อ่านและยอมรับ', { exact: false }).click();
    await page.getByRole('button', { name: 'เข้าสู่ระบบ', exact: true }).click();
    await page.waitForURL('**/topup?**');
    console.log('Guest preview and login-to-checkout passed.');
    await page.getByRole('heading', { name: 'ให้ชื่อแรกของลูก เป็นชื่อที่คุณมั่นใจ' }).waitFor();
    assert.equal(new URL(page.url()).searchParams.get('packageId'), 'tier_pro');
    const returnTo = new URL(page.url()).searchParams.get('returnTo');
    assert.ok(returnTo.includes(preview.draftId));
    evidence.checks.push('Login returns to the selected 249-baht package and preserves the private draft.');
    for (const [name,width,height] of [['mobile',375,812],['tablet',768,1024],['desktop',1440,1000]]) {
        await page.setViewportSize({width,height});
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
        await page.screenshot({path:path.join(outputDir,`${name}-topup.png`),fullPage:true,animations:'disabled'});
    }
    const orderResponse = page.waitForResponse(response => response.url().endsWith('/api/topup/orders') && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'เลือกแพ็ก 249 บาท', exact: true }).click();
    const orderHttp=await orderResponse, orderPayload=await orderHttp.json();
    assert.equal(orderHttp.status(),200,JSON.stringify(orderPayload));
    await page.getByRole('dialog').waitFor();
    await page.setViewportSize({width:375,height:812});
    await page.screenshot({path:path.join(outputDir,'mobile-payment-dialog.png'),fullPage:true,animations:'disabled'});
    await page.getByRole('button',{name:'ปิดหน้าชำระเงิน'}).click();
    const order=orderPayload.order;
    const reference=`codex-qa-${randomUUID()}`;
    // Simulate only the trusted post-verification transaction, marked is_test.
    // No Stripe checkout, Slip2Go request, transfer, email or actual payment occurs.
    const granted=checked(await service.rpc('complete_verified_topup',{p_user_id:state.userId,p_order_id:order.id,p_reference:reference,p_amount_satang:24900,p_gateway:'slip2go',p_is_test:true,p_slip:{trans_id:reference,slip_ref:reference,file_hash:createHash('sha256').update(reference).digest('hex')}}));
    assert.equal(granted.success,true); assert.equal((await profile()).credits,350); assert.equal((await profile()).tier,'pro');
    await page.goto(`${base}${returnTo}`,{waitUntil:'networkidle'});
    await page.getByRole('button',{name:'เปิดชุดเต็ม · 30 เครดิต',exact:true}).click();
    const unlockResponse=page.waitForResponse(response=>response.url().endsWith('/api/premium-analysis/unlock')&&response.request().method()==='POST');
    await page.getByRole('button',{name:'ยืนยันใช้ 30 เครดิต',exact:true}).click();
    const unlockHttp=await unlockResponse, unlocked=await unlockHttp.json();
    assert.equal(unlockHttp.status(),200,JSON.stringify(unlocked)); assert.equal(unlocked.remainingCredits,320);
    assert.equal(unlocked.results.length,preview.total); assert.equal((await profile()).credits,320);
    const retry=await page.request.post(`${base}/api/premium-analysis/unlock`,{data:unlockHttp.request().postDataJSON()});
    assert.equal(retry.status(),200);assert.equal((await retry.json()).status,'already_unlocked');assert.equal((await profile()).credits,320);
    await page.reload({waitUntil:'networkidle'});
    await page.getByText('เปิดชุดชื่อสำเร็จ เก็บไว้ในประวัติแล้ว',{exact:true}).waitFor();
    assert.equal((await profile()).credits,320);
    await page.screenshot({path:path.join(outputDir,'mobile-unlocked.png'),fullPage:true,animations:'disabled'});
    evidence.checks.push('Ordinary test member: 249 package → 350 credits/Pro → full result → 320 credits; retries and reload do not debit again.');
    console.log('Verified 350→320 credits, idempotent unlock and reload.');
    await page.getByRole('button',{name:/^เพิ่มในชื่อที่ชอบ/}).first().click();
    await page.getByRole('button',{name:/^เพิ่มในชื่อที่ชอบ/}).first().click();
    await page.getByRole('button',{name:/^เปรียบเทียบชื่อที่ชอบ/}).click();
    await page.waitForURL('**/compare-names');
    assert.ok(!page.url().includes('surname='));
    await page.screenshot({path:path.join(outputDir,'mobile-compare.png'),fullPage:true,animations:'disabled'});
    evidence.checks.push('Favorite names transfer to comparison without personal data in the URL.');
    const guest=await browser.newContext();
    const guestRead=await guest.request.get(`${base}/api/premium-analysis/drafts/${preview.draftId}`,{headers:{'x-draft-token':preview.token}});
    assert.equal(guestRead.status(),404);
    assert.equal((await guest.request.post(`${base}/api/premium-analysis/unlock`,{data:{draftId:preview.draftId,token:preview.token,requestId:randomUUID()}})).status(),401);
    await guest.close();
    const compareInput={names:unlocked.results.slice(0,4).map(item=>item.name),surname:'ใจดี',day:'monday'};
    const compare=await page.request.post(`${base}/api/compare-names/compare`,{data:compareInput});
    assert.equal(compare.status(),200,await compare.text()); assert.equal((await profile()).credits,310);
    const report=await page.request.post(`${base}/api/compare-names/reports`,{data:compareInput});
    assert.equal(report.status(),200,await report.text()); assert.equal((await profile()).credits,305);
    evidence.checks.push('Paid four-name comparison and PDF/CSV report API work against the installed schema (10 + 5 test credits).');
    const adminRoute=await page.request.get(`${base}/api/admin/commerce`);assert.equal(adminRoute.status(),403);
    evidence.checks.push('Ordinary members cannot access the commerce admin report.');
    const metric=checked(await service.rpc('admin_commerce_metrics',{p_from:'2026-11-03',p_to:'2026-12-03'}));
    const realProfiles=await service.from('user_profiles').select('id',{head:true,count:'exact'}).neq('role','admin').eq('is_test',false);
    if(realProfiles.error) throw realProfiles.error;
    assert.equal(metric.summary.buyers,0); assert.equal(metric.stats.totalUsers,realProfiles.count);
    assert.equal(errors.length,0,errors.join('\n'));
    evidence.checks.push('Test account/receipt are excluded from customer and revenue metrics; no browser runtime errors.');
    await page.goto(`${base}/premium-analysis?intent=rename`,{waitUntil:'networkidle'});
    await page.getByRole('heading',{name:'ชื่อใหม่ที่ตรงกับเป้าหมายของคุณ'}).waitFor();
    await page.getByLabel('นามสกุลของคุณ',{exact:true}).waitFor();
    await page.setViewportSize({width:1440,height:1000});
    await page.screenshot({path:path.join(outputDir,'desktop-rename.png'),fullPage:true,animations:'disabled'});
    await page.goto(`${base}/articles/monday-girl-names-2569-no-sara`,{waitUntil:'domcontentloaded'});
    const articleCta=page.getByRole('link',{name:'ลองคัดชื่อกับนามสกุลของลูก'}).first();
    await articleCta.waitFor();
    await page.getByRole('region',{name:'ลองคัดชื่อเฉพาะนามสกุล'}).screenshot({path:path.join(outputDir,'article-cta.png'),animations:'disabled'});
    await articleCta.click();
    await page.getByLabel('นามสกุลของลูก',{exact:true}).waitFor();
    assert.equal(new URL(page.url()).searchParams.get('day'),'monday');
    evidence.checks.push('Rename entry and the existing Monday-girl article lead to the intended, separate naming flows.');
    checked(await service.from('user_profiles').update({role:'admin'}).eq('id',state.userId).eq('is_test',true));
    const adminReport=await page.request.get(`${base}/api/admin/commerce`);
    assert.equal(adminReport.status(),200,await adminReport.text());
    const costs=await page.request.patch(`${base}/api/admin/commerce/costs`,{data:{id:granted.transaction_id,gatewayFeeSatang:100,serviceCostSatang:200}});
    assert.equal(costs.status(),200,await costs.text());
    await page.goto(`${base}/admin`,{waitUntil:'networkidle'});
    await page.getByRole('heading',{name:'ยอดขายและเส้นทางเติมเครดิต'}).waitFor();
    await page.getByText('ยังไม่มีรายการเติมจากลูกค้าทั่วไปในช่วงนี้',{exact:true}).waitFor();
    for(const [name,width,height] of [['desktop',1440,1000],['mobile',375,812]]){
        await page.setViewportSize({width,height});
        await page.screenshot({path:path.join(outputDir,`${name}-admin.png`),fullPage:true,animations:'disabled'});
        const overflow = await page.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth,wide:[...document.querySelectorAll('main,section,form,table')].filter(element=>element.getBoundingClientRect().right>innerWidth+1).map(element=>({tag:element.tagName,className:element.className,width:element.getBoundingClientRect().width}))}));
        assert.ok(overflow.document<=overflow.viewport+1,`${name} admin overflow: ${JSON.stringify(overflow)}`);
    }
    assert.equal(errors.length,0,errors.join('\n'));
    evidence.checks.push('Marked QA admin can read the real commerce report and save costs on its own excluded test receipt.');
    await writeFile(path.join(outputDir,'verification.json'),JSON.stringify(evidence,null,2));
    console.log(JSON.stringify({success:true,evidence},null,2));
} finally {
    if(browser) await browser.close();
    if(state) await cleanup();
}
