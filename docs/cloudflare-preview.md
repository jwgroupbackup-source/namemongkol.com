# NameMongkol บน Cloudflare Workers

สาขา `codex/cloudflare-preview` ใช้ทดสอบหน้าเว็บสาธารณะและการเข้าสู่ระบบบน `workers.dev` ไม่มีการตั้งโดเมนจริงหรือ DNS และไม่มีการเปลี่ยนค่าที่ Vercel ใช้บน `main`

## ทดสอบจาก GitHub

ใช้ Node.js 24 และ checkout สาขานี้ในไดเรกทอรีสะอาดที่ไม่มีไฟล์ environment ของ production ตั้ง `NEXT_PUBLIC_SUPABASE_URL` และ `NEXT_PUBLIC_SUPABASE_ANON_KEY` ด้วย publishable key และตั้ง `NEXT_PUBLIC_SITE_URL` เป็น URL ของ Worker ก่อน build ให้ตรงกับค่าบน Worker ห้ามใส่ service role, Stripe, LINE, AI หรือคีย์ตรวจสลิป

1. รัน `npm ci` แล้ว `npm run build:vinext` เพื่อสร้างภาพย่อและ Worker ตรวจ TypeScript ด้วย `npx tsc --noEmit` และ `npx tsc -p tsconfig.worker.json` แยกกัน เนื่องจากเบราว์เซอร์และ Worker กำหนดชนิดข้อมูลของ `Response.json()` ต่างกัน
2. รัน `npm run start:vinext -- --host 127.0.0.1 --port 4196 --strictPort` แล้วรัน `npm run test:preview` ในอีกเทอร์มินัล
3. ตรวจว่าใช้บัญชีที่ต้องการด้วย `npx cf auth whoami` แล้วรัน `npx cf deploy --prebuilt --dry-run` และ `npm run deploy:vinext` จาก build ที่ตรวจไว้ใน checkout เดียวกัน คำสั่งนี้ใช้ Cloudflare CLI โดยตรงสำหรับเว็บทดลองที่ไม่มีแคชถาวร
4. รัน `npm run test:preview -- https://namemongkol-preview.<account>.workers.dev` โดยแทนที่ชื่อบัญชีด้วยค่าที่ Cloudflare แสดง

## ทดสอบการเข้าสู่ระบบ

เพิ่ม `https://namemongkol-preview.<account>.workers.dev/auth/callback` ใน Supabase Authentication → URL Configuration → Redirect URLs โดยคง Site URL ของเว็บจริงไว้ ระบบจะจำหน้าปลายทางในคุกกี้ชั่วคราว 10 นาทีเพื่อให้ URL ที่ส่งไปตรงกับค่าที่ลงทะเบียน

ใช้บัญชีทดสอบที่มีอยู่แล้วบน Supabase โครงการเดียวกับเว็บจริง การเข้าด้วยบัญชีโซเชียลใหม่อาจสร้างสมาชิกจริงได้ ตรวจว่าล็อกอินแล้วแสดงชื่อสมาชิกหลังรีเฟรช และออกจากระบบเฉพาะเซสชันของเว็บทดลองได้

Worker รับ POST เฉพาะ JSON จากเว็บเดียวกันที่ `/api/auth/login` และส่งต่อคุกกี้เฉพาะ GET `/auth/callback` หน้าเข้าสู่ระบบและผลการยืนยันตัวตนใช้ `private, no-store` ทุกหน้าส่งคำสั่ง noindex เว็บทดลองปิดการสมัครด้วยอีเมล รีเซ็ตรหัสผ่าน เติมเงิน ใช้เครดิต หลังบ้าน และ Server Actions ฝั่งเบราว์เซอร์อนุญาตเฉพาะการดูแลเซสชันและอ่านโปรไฟล์ผ่านสิทธิ์ Supabase เดิม

หน้าเว็บใช้ภาพต้นฉบับและภาพย่อที่สร้างตอน build ยังไม่ได้กำหนด Cloudflare Images หรือแคช ISR แบบถาวรสำหรับ production
