# NameMongkol บน Cloudflare Workers

สาขา `codex/cloudflare-preview` ใช้สำหรับทดสอบหน้าเว็บสาธารณะบน `workers.dev` เท่านั้น ไม่มีการตั้งโดเมนจริงหรือ DNS และไม่มีการเปลี่ยนค่าที่ Vercel ใช้บน `main`

## ทดสอบจาก GitHub

ใช้ Node.js 24 และ checkout สาขานี้ในไดเรกทอรีสะอาดที่ไม่มีไฟล์ environment ของ production ตั้งเฉพาะ `NEXT_PUBLIC_SUPABASE_URL` และ `NEXT_PUBLIC_SUPABASE_ANON_KEY` ด้วย publishable key สำหรับข้อมูลสาธารณะ ห้ามใส่ service role, Stripe, LINE, AI หรือคีย์ตรวจสลิป

1. รัน `npm ci` แล้ว `npm run build:vinext` เพื่อสร้างภาพย่อและ Worker
2. รัน `npm run start:vinext -- --host 127.0.0.1 --port 4196 --strictPort` แล้วรัน `npm run test:preview` ในอีกเทอร์มินัล
3. ตรวจว่าใช้บัญชีที่ต้องการด้วย `npx cf auth whoami` แล้วรัน `npx cf deploy --prebuilt --dry-run` และ `npm run deploy:vinext` จาก build ที่ตรวจไว้ใน checkout เดียวกัน คำสั่งนี้ใช้ Cloudflare CLI โดยตรงสำหรับเว็บทดลองที่ไม่มีแคชถาวร
4. รัน `npm run test:preview -- https://namemongkol-preview.<account>.workers.dev` โดยแทนที่ชื่อบัญชีด้วยค่าที่ Cloudflare แสดง

โหมดนี้ปิดการเขียนผ่าน API และ Server Actions ปิดหน้าเข้าสู่ระบบและเติมเครดิต ไม่รับคุกกี้สมาชิก และส่งคำสั่ง noindex ข้อมูลสาธารณะยังอ่านจาก Supabase จึงอาจใช้โควตาการอ่านได้ หน้าเว็บใช้ภาพต้นฉบับและภาพย่อที่สร้างตอน build ยังไม่ได้กำหนด Cloudflare Images หรือแคช ISR แบบถาวรสำหรับ production
