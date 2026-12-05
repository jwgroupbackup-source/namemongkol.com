# เปลี่ยนชื่อมงคล: หน้า Pro และการวัดผล

## สิ่งที่ปรับ

- ใช้ `/premium-search` เป็นหน้าเป้าหมายหลัก โดยคง URL เดิม สูตรคำนวณ ตัวกรอง และเงื่อนไขเครดิต
- Title: “เปลี่ยนชื่อมงคลตามวันเกิด คัดชื่อด้วย Pro | NameMongkol”; description, Open Graph, Twitter และ WebPage JSON-LD ใช้ข้อความสอดคล้องกัน
- บทนำก่อนตัวกรองอธิบายขอบเขตฟรีกับการปลดล็อก คู่มือด้านล่างแสดงขั้นตอนเลือกชื่อและตัวอย่างข้อมูลสมมติ “กานต์ ใจดี” โดยคำนวณผลรวมด้วย `calculateScore` เดิม
- เนื้อหาคู่มือและ FAQ เรนเดอร์จาก Server Components ข้างส่วนเครื่องมือค้นหา FAQ ที่แสดงกับ FAQPage JSON-LD ใช้ข้อมูลชุดเดียว ไม่มีการรับประกัน FAQ rich results
- บทความเช็กลิสต์ก่อนเปลี่ยนชื่อและคู่มือปี 2569 เชื่อมหน้า Pro ทั้งในเนื้อหาและเส้นทางท้ายบทความ ลิงก์ในเนื้อหาเรนเดอร์ผ่าน component เฉพาะสองบทความ จึงใช้ได้ทั้งเนื้อหาจาก CMS และไฟล์ใน repo โดยคงลำดับเลือกแหล่งเนื้อหาเดิม หน้า Pro เชื่อมกลับคู่มือทั้งสอง ไม่มีการย้าย URL หรือรวม canonical ของเนื้อหาต่างเจตนา

## ข้อมูลตั้งต้นที่ยืนยันได้

ตรวจหน้า production ก่อนปรับเมื่อ 5 ธันวาคม 2569: `/premium-search` ตอบกลับ 200, robots meta เป็น `index, follow`, canonical เป็น `https://www.namemongkol.com/premium-search`, Title/H1 มี “เปลี่ยนชื่อมงคล”, robots.txt ไม่บล็อกหน้า และ sitemap.xml มี URL นี้

ตรวจข้อมูล GSC ผ่าน session ของเจ้าของเว็บแล้ว โดยแยกคำตรงตัวกับกลุ่มคำ ประเทศไทย และช่วงเปรียบเทียบ 28 วัน รวมถึง URL Inspection ของหน้า Pro เก็บตัวเลขและหน้าที่ปรากฏไว้ในรายงานส่วนตัวนอก Git การค้นหาเองและผลค้นหาสาธารณะไม่ใช้แทนข้อมูล GSC และการที่หลายหน้าแสดงคำใกล้กันเพียงอย่างเดียวยังไม่ยืนยันสาเหตุจากการแย่งอันดับ

## เก็บ baseline ใน Search Console

1. ใช้ property ของ namemongkol.com, Search type = Web, Country = Thailand และข้อมูลครบวันแล้ว ย้อนหลัง 3 เดือน
2. ตรวจ URL Inspection ของหน้า Pro: สถานะ indexed, Google-selected canonical, last crawl และ HTML ที่ Google อ่านได้ รวมทั้ง robots/noindex ของหน้าจริงหลังเผยแพร่
3. ดู query แบบตรงตัว `เปลี่ยนชื่อมงคล` และอีกชุดแบบ contains วลีเดียวกัน แยกผลสองกลุ่ม เก็บ clicks, impressions, CTR และ average position พร้อม Pages ที่ปรากฏในแต่ละกลุ่ม
4. เปรียบเทียบ 28 วันล่าสุดกับ 28 วันก่อนหน้า โดยใช้เงื่อนไขเดิม แล้วตรวจ mobile/desktop แยกเมื่อมีข้อมูลพอ หากคำตรงตัวไม่มีแถว ให้บันทึกว่าไม่พบแถวที่รายงาน ไม่อนุมานว่าไม่มีการแสดงผลทุกกรณี เพราะ GSC อาจไม่แสดง query บางรายการ
5. เก็บวันที่เผยแพร่และวันที่ Google crawl ใหม่แยกกัน ใช้ baseline ก่อนเผยแพร่เทียบกับ 28 วันหลัง crawl ใหม่ ไม่ขอ index ซ้ำรายวัน

นำเข้าไฟล์ Queries, Pages และ Chart แยกกันได้ที่ `/admin/search-console` ซึ่งมีอยู่แล้ว ห้ามนำตาราง Queries กับ Pages มา join เพื่อสร้างความสัมพันธ์ที่ไม่มีใน export ข้อมูลดิบและรายงานจริงต้องเก็บไว้นอก Git

## ติดตามหลังเผยแพร่

- ตรวจ HTML, robots และ canonical บน production อีกครั้งหลัง deploy และใช้ URL Inspection ขอ index หากจำเป็น
- ทบทวนรายสัปดาห์: impressions/clicks ของคำตรงตัวและกลุ่มคำ, URL ที่แสดงผล, CTR, average position และจำนวนตัวอย่างข้อมูล
- ใช้ `gsc:weekly:name-seo` เดิม ซึ่งรองรับ `change-name-exact`, `change-name` และหน้า Pro กับบทความทั้งสองแล้ว เฉพาะเมื่อมี CSV แบบ query+page จริง:

```powershell
npm run gsc:weekly:name-seo -- --input C:/seo-private/current.csv --compare C:/seo-private/previous.csv --output C:/seo-private/change-name-weekly.md --period "YYYY-MM-DD to YYYY-MM-DD"
```

- หากหน้าไม่ indexed ให้แก้เหตุที่ URL Inspection รายงานก่อน หาก indexed แต่มีข้อมูลน้อย ให้สะสมข้อมูลและทบทวนเนื้อหา/ลิงก์ ไม่สรุปจากการค้นหาเอง หากมี impressions แต่ CTR ต่ำ ให้พิจารณา Title/description เทียบตำแหน่งและคำค้นจริง หากหลาย URL แสดงคำเดียวกัน ให้ตรวจเจตนาและแนวโน้มก่อนสรุปว่าแย่งอันดับ
- รอบนี้ไม่ตั้ง KPI อันดับหรือเปอร์เซ็นต์เติบโตเมื่อยังไม่มี baseline ไม่สร้างระบบรายงานหรือ automation เพิ่ม

อ้างอิง: [Google Search Console Performance](https://support.google.com/webmasters/answer/7576553?hl=en), [URL Inspection](https://support.google.com/webmasters/answer/9012289?hl=en), [ข้อจำกัด query และการ export](https://support.google.com/webmasters/answer/12919797?hl=en)

## ผลตรวจในเครื่อง

- `npm test -- articleNamingJourney premiumSearch NamingIntentLinks premiumAplusImport`: 4 ไฟล์ / 18 tests ผ่าน รวมเส้นทางเฉพาะบทความเปลี่ยนชื่อและการแสดงลิงก์ก่อน hydration
- ESLint ของไฟล์ที่แก้และหน้า Pro: 0 errors, 0 warnings
- Production build ผ่านครบ 243 หน้า ด้วย `$env:CIRCLE_NODE_TOTAL='2'; npm run build` (1 worker) หลังอนุญาตเครือข่ายและล้างเฉพาะ cache ข้อผิดพลาดเครือข่ายสองรายการจากการ build ใน sandbox ไม่เปลี่ยน config หรือเกณฑ์เผยแพร่ชื่อเพื่อให้ build ผ่าน
- ตรวจ HTML ที่ build สร้างจริงของ Pro และบทความทั้งสอง: H1 หน้าเดียวละหนึ่งรายการ, canonical ตรงหน้า, Title แบรนด์ครั้งเดียว, description ตรง Open Graph/Twitter, บทนำอยู่ก่อนตัวกรอง, FAQ 6 ข้อตรงกับ FAQPage JSON-LD และตัวอย่างได้ 19 + 20 = 39
- บทความทั้งสองมีลิงก์ Pro ใน `<article>` และมีเส้นทางไปเครื่องมือ หน้า Pro มีลิงก์กลับคู่มือทั้งสอง
- ตรวจเบราว์เซอร์ที่ 1280 และ 390 พิกเซล ไม่มี horizontal overflow; เลือกวันจันทร์ เปิดตัวเลือกเดช แล้วล้างกลับทุกวันเกิดได้; FAQ เปิดอ่านได้
- ทดสอบ Pro → บทความเช็กลิสต์ → Pro → `/name-check` สำเร็จ ไม่พบ console error ในหน้าที่ตรวจ และไม่ได้ยืนยันปลดล็อกหรือหักเครดิต
- ข้อมูล GSC จริงอยู่ใน `.local/seo-change-name/` ซึ่งตรวจแล้วว่า Git ignore ไม่รวมในไฟล์เผยแพร่ รอบนี้ยังไม่ได้ deploy หรือขอ index ของเวอร์ชันใหม่

## แก้ Error ระหว่างกรองชื่อในโหมดพัฒนา

- ยืนยันการเกิดซ้ำใน Chrome เดิม: โหลดหน้า Pro แล้วเปลี่ยนวันเกิดและเพศ พบ `The children should not have changed if we pass in the same set.` จาก `React Developer Tools / installHook.js` การเพิ่ม DOM wrapper อย่างเดียวยังเกิดซ้ำ
- ย้ายกรอบหน้าและคู่มือไปประกอบใน Server Page โดยให้คู่มือและ `NamingApproachSummary` เป็น sibling ของ `ClientPage` จึงไม่ส่งต้นไม้ Server Component ผ่าน props ของส่วนค้นหาที่เปลี่ยน state ส่วนบทนำแยกเป็น `PremiumSearchIntro` ซึ่งยังแสดงใน HTML เริ่มต้นได้
- ทดสอบ Chrome เดิมหลังแก้: โหลดใหม่หลายครั้ง เปลี่ยนวันเกิด/เพศ เลือกหมวดอักษรและผลรวม ล้างตัวกรอง และไปหน้า `/search` แล้วย้อนกลับ Pro ไม่พบ console error ใหม่ หน้าแสดง H1 หนึ่งรายการและ FAQ หกข้อครบ
- Tests เดิมที่เกี่ยวข้องผ่าน 4 ไฟล์ / 18 tests, ESLint ของไฟล์ Pro ที่แก้ และ `npx tsc --noEmit` ผ่าน ไม่เปลี่ยน React hook ของ DevTools หรือปิดการรายงาน Error
