# NameMongkol บน Cloudflare Workers

สาขา `codex/cloudflare-readiness` ใช้ทดสอบต่อจาก `codex/cloudflare-preview` บน Worker เดิม ไม่มีการตั้งโดเมนจริงหรือ DNS และไม่มีการเปลี่ยนค่าที่ Vercel ใช้บน `main` อ่าน [ผลตรวจความพร้อม](./cloudflare-readiness.md) ก่อนนำไปใช้งาน

## ทดสอบจาก GitHub

ใช้ Node.js 24 และ checkout สาขานี้ในไดเรกทอรีสะอาดที่ไม่มีไฟล์ environment ของ production ตั้ง `NEXT_PUBLIC_SUPABASE_URL` และ `NEXT_PUBLIC_SUPABASE_ANON_KEY` ด้วย publishable key และตั้ง `NEXT_PUBLIC_SITE_URL` เป็น URL ของ Worker ก่อน build ให้ตรงกับค่าบน Worker ห้ามใส่ service role, Stripe, LINE, AI หรือคีย์ตรวจสลิป

1. รัน `npm ci` แล้ว `npm run build:vinext` เพื่อสร้างภาพย่อและ Worker ตรวจ TypeScript ด้วย `npx tsc --noEmit` และ `npx tsc -p tsconfig.worker.json` แยกกัน เนื่องจากเบราว์เซอร์และ Worker กำหนดชนิดข้อมูลของ `Response.json()` ต่างกัน
2. รัน `npm run start:vinext -- --host 127.0.0.1 --port 4196 --strictPort` แล้วรัน `npm run test:preview` ในอีกเทอร์มินัล
3. ตรวจว่าใช้บัญชีที่ต้องการด้วย `npx cf auth whoami` แล้วรัน `npx cf deploy --prebuilt --dry-run` และ `npm run deploy:vinext` จาก build ที่ตรวจไว้ใน checkout เดียวกัน คำสั่งนี้ใช้ Cloudflare CLI โดยตรงสำหรับเว็บทดลองที่ไม่มีแคชถาวร
4. รัน `npm run test:preview -- https://namemongkol-preview.<account>.workers.dev` โดยแทนที่ชื่อบัญชีด้วยค่าที่ Cloudflare แสดง

## ทดสอบการเข้าสู่ระบบ

เพิ่ม `https://namemongkol-preview.<account>.workers.dev/auth/callback` ใน Supabase Authentication → URL Configuration → Redirect URLs โดยคง Site URL ของเว็บจริงไว้ ระบบจะจำหน้าปลายทางในคุกกี้ชั่วคราว 10 นาทีเพื่อให้ URL ที่ส่งไปตรงกับค่าที่ลงทะเบียน

ใช้บัญชีทดสอบที่มีอยู่แล้วบน Supabase โครงการเดียวกับเว็บจริง การเข้าด้วยบัญชีโซเชียลใหม่อาจสร้างสมาชิกจริงได้ ตรวจว่าล็อกอินแล้วแสดงชื่อสมาชิกหลังรีเฟรช และออกจากระบบเฉพาะเซสชันของเว็บทดลองได้

Worker รับ POST เฉพาะ JSON จากเว็บเดียวกันที่ `/api/auth/login`, `/api/search/unlock`, `/api/premium-analysis` และการอ่านที่ระบุใน `previewReadQueries` ของ `src/lib/previewRoutes.ts` หน้าและ API ที่ใช้เซสชันส่ง `private, no-store` เว็บทดลองใช้ noindex และปิดการสมัครด้วยอีเมล รีเซ็ตรหัสผ่าน เติมเงิน การใช้เครดิตกับบริการอื่นและ Server Actions

ทั้งการโหลดเพิ่มและการคัดชื่อ VVIP ใช้ได้เฉพาะบัญชีทดสอบที่เซิร์ฟเวอร์กำหนด `app_metadata.nm_preview_tester = true` และยังต้องผ่านกฎสมาชิกตามปกติ ห้ามเพิ่มสิทธิ์หรือเติมเครดิตให้บัญชีลูกค้าเพื่อทดสอบ

## คัดชื่อ VVIP บนหน้า `/premium-analysis`

**เมื่อยืนยันจะใช้ 30 เครดิตจริงจากบัญชีเดียวกับเว็บไซต์หลักเพื่อคัด 20 ชื่อ** หน้าเว็บอ่านราคาแพ็กเกจจาก `GET /api/pricing` เซิร์ฟเวอร์ตรวจบัญชี สิทธิ์ VVIP และยอดเครดิตก่อนเรียก `complete_legacy_premium_analysis` เพื่อหักเครดิตและบันทึกผลในธุรกรรมเดียวกัน ถ้าการเชื่อมต่อขาด ให้กลับมาที่หน้าเดิมในแท็บเดิม ระบบตรวจผลผ่าน `GET /api/premium-analysis` และใช้เลขรายการเดิมเมื่อลองซ้ำ

ตั้ง Worker Secret ชื่อ `NM_PREMIUM_SUPABASE_SECRET` บน `namemongkol-preview` เท่านั้น ใช้คีย์ service role ของโครงการ Supabase เดียวกัน ผ่านช่องป้อนของ `npx wrangler secret put NM_PREMIUM_SUPABASE_SECRET --name namemongkol-preview` หรือ stdin คีย์นี้มีสิทธิ์สูงและใช้เฉพาะฝั่งเซิร์ฟเวอร์ขณะทำงาน ห้ามใส่ในไฟล์ build, Git, `NEXT_PUBLIC_*` หรือกำหนดเป็น `SUPABASE_SERVICE_ROLE_KEY` ให้บริการอื่นใน Worker

รัน `npm test -- src/lib/premiumAnalysisServer.test.ts src/lib/premiumAnalysisRequest.test.ts` เพื่อทดสอบกรณีจำลองโดยไม่ใช้เครดิตจริง

## โหลดรายชื่อเพิ่มเติมบนหน้า `/search`

**การกดยืนยันใช้ 10 เครดิตจริงจากบัญชีเดียวกับเว็บไซต์หลัก** ระบบเตรียมรายชื่อที่ไม่ซ้ำสูงสุด 20 ชื่อก่อนขอยืนยัน ชุดสุดท้ายอาจเหลือน้อยกว่า 20 ชื่อ โดยแสดงจำนวนจริงและราคาเดียวกันก่อนให้ตัดสินใจ

เซิร์ฟเวอร์ตรวจบัญชีและยอดเครดิตอีกครั้ง แล้วเรียก `deduct_credits` ในสิทธิ์ผู้ใช้ที่เข้าสู่ระบบ บัญชี Pro และ VVIP จะบันทึกรายชื่อที่ปลดล็อกไว้ในประวัติ หากบันทึกประวัติไม่ได้ ระบบยังแสดงรายชื่อที่ชำระแล้ว หากการเชื่อมต่อขาดช่วง ให้ตรวจสอบยอดก่อนทำรายการใหม่

ทดสอบด้วย `npm test -- src/app/search src/app/api/search/unlock` ซึ่งจำลองธุรกรรมทั้งหมด การรัน `npm run test:preview` บนเว็บทดลองจะส่งเฉพาะคำขอที่ไม่มีข้อมูลยืนยันการซื้อและไม่มีคุกกี้สมาชิก

## หน้าผู้ดูแลแบบอ่านอย่างเดียว

- เปิดเมนูภาพรวม รายชื่อ รายชื่อ Premium ชื่อสัตว์เลี้ยง แพ็กเกจ ผู้ใช้ ตั้งค่า Analytics บทความ วอลเปเปอร์ และความหมายคู่เลขให้ผู้ดูแลอ่าน ระบบตรวจบัญชีจาก Supabase Auth แล้วตรวจบทบาทจากฐานข้อมูลทั้งตอนเปิดหน้าและตอนอ่านข้อมูล สมาชิกทั่วไปได้รับ 403 ผู้ที่ยังไม่ได้เข้าสู่ระบบจะไปหน้าเข้าสู่ระบบพร้อมเส้นทางกลับ
- รายการหน้าและ API ที่อนุญาตอยู่ใน `src/lib/previewRoutes.ts` แพ็กเกจอ่านผ่าน `/api/pricing` การตั้งค่าจำกัดเฉพาะรายการที่ใช้แสดงผลและไม่อ่าน `app_secrets` การบันทึก การปรับเครดิต การเปลี่ยนสิทธิ์ และหน้าแอดมินอื่นยังปิดอยู่
- รัน `npm test -- src/lib/previewAdmin.test.ts` เพื่อทดสอบการแยกสิทธิ์ และ `npm run test:preview` เพื่อตรวจการส่งกลับหน้าเข้าสู่ระบบ การป้องกันข้อมูล และการปฏิเสธคำขอแก้ไข

หน้าเว็บใช้ภาพต้นฉบับและภาพย่อที่สร้างตอน build ยังไม่ได้กำหนด Cloudflare Images หรือแคช ISR แบบถาวรสำหรับ production
