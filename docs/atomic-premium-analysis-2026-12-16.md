# แก้ไขเร่งด่วน: ธุรกรรมเครดิตวิเคราะห์ชื่อมงคลขั้นสูง

## ปัญหาและผลหลังแก้

หน้า `/premium-analysis` เดิมหัก 30 เครดิตใน browser ก่อนสร้างผล และพยายามคืนด้วยจำนวนติดลบเมื่อเกิด exception ซึ่ง RPC ปฏิเสธ อีกทั้งการบันทึกประวัติอยู่นอกธุรกรรมเดียวกับการหักเครดิต

เปลี่ยนเป็นให้ API ตรวจสมาชิกและสร้างผลจาก catalog ฝั่ง server ก่อน จากนั้นบันทึกผล สิทธิ์เปิดผล ประวัติการวิเคราะห์ รายการหักเครดิต และ event ที่ยืนยันจาก server ในธุรกรรม Postgres เดียว หากการเขียนส่วนใดล้มเหลว ธุรกรรมทั้งหมดจะ rollback จึงไม่มีการหักก่อนแล้วต้องคืนผ่าน client

ยังใช้เงื่อนไข VVIP และราคา 30 เครดิตของหน้าปัจจุบัน การใช้ welcome credit ก่อน purchased credit และกฎหมดอายุ 30 วันเหมือนเดิม ไม่สร้างรายการหักหรือคืนย้อนหลังให้สมาชิกจากข้อมูลที่ไม่ครบ

## การลองซ้ำและกู้ผล

- Browser สร้าง request UUID หลังผู้ใช้ยืนยัน และเก็บคู่กับ hash ของ input ใน sessionStorage โดยไม่เก็บนามสกุลหรือวันเกิด
- หากตอบกลับไม่ถึง browser การลองข้อมูลเดิมจะใช้ UUID เดิม แม้ยอดหลังหักจะเหลือศูนย์ ระบบคืน snapshot เดิมโดยไม่หักเพิ่ม
- ป้องกันคลิกซ้ำตั้งแต่ก่อนเปิด confirmation; การเปิดชุดใหม่ใช้ request ใหม่
- หลัง reload อ่านผลที่บันทึกสำเร็จล่าสุดผ่าน GET ที่ตรวจเจ้าของและใช้ `private, no-store`; GET ไม่เรียก generation หรือ debit
- ถ้า browser ไม่สามารถเก็บเลขรายการ ระบบหยุดก่อนส่งคำขอซื้อ เพื่อให้การลองซ้ำมีตัวระบุที่เชื่อถือได้
- ถ้าสร้างผลไม่ได้หรือไม่มีชื่อที่ตรงเงื่อนไข ไม่เรียกธุรกรรมหักเครดิต

## ฐานข้อมูล

ติดตั้ง migration [20261216061041_atomic_legacy_premium_analysis.sql](../supabase/migrations/20261216061041_atomic_legacy_premium_analysis.sql) ใน Supabase แล้ว ชื่อไฟล์ตรงกับ version ที่ฐานข้อมูลบันทึกจริง

- เพิ่ม metadata ใน credit_transactions สำหรับ request ID, service, welcome_credits_spent, purchased_credits_spent และ server_verified ของ flow ใหม่
- ใช้ premium_analysis_drafts ที่มีอยู่เก็บ snapshot โดยใช้ request UUID เป็น primary key ตรวจเจ้าของ, hash และ input เมื่อเปิดซ้ำ
- `complete_legacy_premium_analysis` ล็อกแถวกระเป๋าเครดิตด้วย FOR UPDATE ตรวจยอดและ VVIP อีกครั้งก่อนเขียน
- ฟังก์ชันเป็น SECURITY INVOKER, search_path ว่าง และเรียกได้เฉพาะ service_role; ตรวจจริงแล้ว anon/authenticated ไม่มี EXECUTE
- การติดตั้งไม่มีรายการ spend ของบริการใหม่นี้ และไม่ได้เปลี่ยนยอดเครดิตสมาชิก
- ตรวจ issues ระดับ critical หลังติดตั้งแล้วไม่พบรายการใน health/security/performance checks

## หลักฐานตรวจสอบ

- Vitest ทั้ง repository: 128 files ผ่าน, 685 tests ผ่าน, 1 test skipped
- TypeScript และ ESLint สำหรับไฟล์ที่แก้ผ่าน
- ESLint ทั้ง repository ผ่าน exit 0: ไม่มี error และมี warning เดิมนอกไฟล์ที่แก้ 40 รายการ
- Full production build (`npm run build`) ผ่าน exit 0 สร้าง static pages ครบ 243 หน้า และมี API ใหม่ใน route manifest
- Production server ในเครื่อง: GET/POST ของ API เมื่อไม่ล็อกอินตอบ 401 พร้อม `private, no-store`; หน้าวิเคราะห์ตอบ 200
- ตรวจ Supabase Data API จริงด้วย service role และ input ว่าง: ฟังก์ชันใหม่ตอบ `P0001 / Invalid analysis request` ก่อนอ่านหรือเปลี่ยนกระเป๋าเครดิต ยืนยันว่า schema cache เห็น RPC แล้ว
- [SQL integration test](../scripts/test-premium-analysis-atomic.mjs): ตรวจสิทธิ์ RPC, VVIP, welcome/purchased ผสม, โบนัสหมดอายุ, เครดิตไม่พอ, snapshot ว่าง, owner isolation, input conflict, ผลเดิมหลังยอดศูนย์/เปลี่ยน tier, source split ใน ledger, retry snapshot เดิม และ rollback หลัง wallet/history เขียนแล้วแต่ ledger ล้มเหลว
- SQL test ใช้ PGlite และเรียกคำขอ duplicate/competing ผ่านคิวของ connection เดียว จึงยังไม่ใช่การทดสอบโหลดหลาย connection บน production
- ไม่ใช้บัญชีสมาชิกจริงเพื่อทดสอบหักเครดิต

โค้ดหลัก: [API](../src/app/api/premium-analysis/route.ts), [server flow](../src/lib/premiumAnalysisServer.ts), [request identity](../src/lib/premiumAnalysisRequest.ts), [client](../src/app/premium-analysis/ClientPage.tsx)

งาน UX ตาม [แผนเพิ่มการใช้โบนัส](welcome-credit-improvement-plan-2026-12-16.md) เช่น ปุ่มเริ่มใช้โบนัสและยอดบนมือถือ เป็นงานชุดถัดไป การแก้ครั้งนี้ครอบคลุมส่วนเร่งด่วนด้านความถูกต้องของธุรกรรมเครดิต
