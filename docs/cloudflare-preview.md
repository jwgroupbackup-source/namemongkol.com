# NameMongkol บน Cloudflare Workers

## เว็บทดลองที่เชื่อมกับ GitHub

Workers Builds ใช้สาขา `codex/cloudflare-readiness` ของ `jwgroupbackup-source/namemongkol.com` ใน Worker `namemongkol-preview` คำสั่ง build คือ `npm run build:vinext` และ deploy คือ `npm run deploy:vinext` สาขา `main` กับโดเมนจริงยังอยู่บน Vercel

- ใช้ Node.js 24 และตั้งเฉพาะ `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL` และ `NEXT_PUBLIC_SUPABASE_ANON_KEY` ที่เป็น publishable key สำหรับ build ให้ตรงกับ runtime
- ค่าเริ่มต้นของ Vinext คือ `NEXT_PUBLIC_CF_WORKER=1`, `NEXT_PUBLIC_CF_STAGING=1` และ `NEXT_PUBLIC_CF_PREVIEW=0` เรียกใช้งานส่วนสมาชิกและแอดมินได้ โดยยังแยกการเงิน รายงาน และข้อมูลวิเคราะห์ออกจากเว็บจริง
- เก็บ `NM_PREMIUM_SUPABASE_SECRET` ใน Worker runtime เฉพาะบริการเครดิตเดิม ห้ามนำคีย์นี้ไปใช้กับแอดมินหรือใส่ใน build
- ใช้ callback ที่ตรงกับรายการ Supabase ที่ลงทะเบียนไว้ที่ `/auth/callback` เส้นทางกลับอยู่ในคุกกี้ชั่วคราวของโฮสต์นั้น การสมัครสมาชิก การใช้เครดิตเมื่อกดยืนยัน และการแก้ข้อมูลมีผลจริงในฐานร่วม การออกจากระบบบนเว็บทดลองมีผลเฉพาะเซสชันนี้
- เว็บทดลองส่ง noindex และปิดการส่งสถิติเข้าเว็บจริง หน้าเติมเครดิตแสดงแพ็กเกจและลิงก์ไปเว็บหลัก ระบบปิดการสร้างรายการชำระเงิน การตรวจสลิป และ webhook ของ Stripe กับ LINE

## สิทธิ์หลังบ้าน

แสดงเมนูเดิม 16 รายการและตั้งค่าระบบอีกหนึ่งรายการ แอดมินใช้สิทธิ์จากบัญชีที่ล็อกอินผ่าน Supabase RLS ตรวจบทบาทจากตาราง user_profiles ก่อนเข้าหน้าหรือ API การเปลี่ยนข้อมูล เครดิต บทบาท ราคา และการตั้งค่า มีผลต่อทั้งสองเว็บทันทีตามเงื่อนไขของระบบ

รายชื่อที่เคยวิเคราะห์ สมาชิกที่กลับมาใช้งาน ผู้เข้าชมรายวัน และ Google Search Console ต้องใช้ RPC ที่จำกัดไว้เฉพาะ service_role บนเว็บทดลองจึงแสดงคำอธิบายและปิดทั้งสี่รายงาน รวมถึง API ของรายงาน

[กฎสิทธิ์แอดมิน](../supabase/migrations/20261228075247_namemongkol_session_admin_permissions.sql) เพิ่มสิทธิ์อ่านและอัปเดตรีวิว อ่านรายการแจ้งโอน และลบชื่อ Premium เฉพาะผู้ดูแลที่ล็อกอินและไม่ใช่บัญชีนิรนาม มีผลทุกโฮสต์ที่ใช้ฐานเดียวกัน ไม่เพิ่มสิทธิ์แก้สลิปหรือสิทธิ์สมาชิกทั่วไป การย้อนรุ่น Worker จะไม่เปลี่ยนกฎในฐานข้อมูล

## ตรวจซ้ำ

1. รัน `npm ci`, `npm run build:vinext`, `npx tsc --noEmit`, `npx tsc -p tsconfig.worker.json` และ `npm test -- --maxWorkers=2 --testTimeout=30000` ใน checkout ที่มีเฉพาะตัวแปรสาธารณะ
2. รัน `npm ci --prefix scripts/cloudflare-qa --ignore-scripts` และ `node scripts/cloudflare-qa/postgres.mjs` เพื่อตรวจฐานจำลองในหน่วยความจำ หรือ `node scripts/test-admin-session-policies.mjs` เฉพาะสิทธิ์แอดมิน
3. เริ่ม `npm run start:vinext -- --host 127.0.0.1 --port 4196 --strictPort` แล้วรัน `npm run test:preview` และ `node scripts/cloudflare-qa/routes.mjs` ในอีกเทอร์มินัล
4. หลัง Deploy ตรวจเวอร์ชันที่รับทราฟฟิก จากนั้นใช้ `npm run test:preview -- https://namemongkol-preview.nattee-pao.workers.dev` และ `node scripts/cloudflare-qa/routes.mjs --remote` ตรวจผ่าน HTTP โดยไม่ส่งข้อมูลบัญชีจริงหรือยืนยันซื้อ การได้ 401, 403 หรือ 307 ที่คาดไว้ยืนยันการกันผู้ไม่มีสิทธิ์เท่านั้น

## ก่อนย้ายโดเมน

โหมดจริงต้องใช้ Worker แยกชื่อ `namemongkol` โดยกำหนด `NM_CF_TARGET=production` พร้อม URL เว็บหลัก เฉพาะเมื่อพร้อมย้ายแล้ว ปิด workers.dev สำหรับรุ่นจริง อย่าตั้งค่านี้บน Worker ทดลอง ต้องทดสอบ callback, โดเมน, การจัดเก็บไฟล์, แคช, รายงาน และการชำระเงินแบบ sandbox ก่อนเปิดรับเงินจริง คงตัวรับ webhook ที่ทำงานเพียงชุดเดียว

คีย์ฝั่งเซิร์ฟเวอร์ของรุ่นจริงประกอบด้วย `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SLIP2GO_SECRET_KEY`, `CHANNEL_SECRET`, `CHANNEL_ACCESS_TOKEN` ตามบริการที่เปิดใช้ ระบุ `LINE_ADMIN_USER_ID` หากต้องการแจ้งเตือนแอดมิน และตรวจการตั้งค่า Gemini ในระบบเดิม LINE รับสลิปจากบัญชีที่เชื่อมและยืนยันแล้วเท่านั้น ห้ามใส่รหัสลับลง Git หรือส่งไปเบราว์เซอร์
