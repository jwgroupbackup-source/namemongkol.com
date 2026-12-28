# ผลตรวจเส้นทางแบบผู้เยี่ยมชม บนเครื่อง

ตรวจเมื่อ 2026-12-28T07:49:55.723Z • คอลัมน์เวลารวมการอ่านข้อมูลหนึ่งคำขอ หน่วยมิลลิวินาที

ตรวจเฉพาะ GET แบบไม่เข้าสู่ระบบ ไม่ส่งคำขอเขียนข้อมูลหรือเรียกเว็บฮุก ทั้งในเครื่องและบน Worker

สถานะ 401/403/405 ที่ตรงกับกฎยืนยันการปฏิเสธคำขอ ส่วน 307 ต้องกลับไปหน้าเข้าสู่ระบบบนเว็บไซต์เดียวกัน ยังไม่ได้ยืนยันสิทธิ์หลังล็อกอินหรือการทำรายการจริง

| กลุ่ม | วิธี | เส้นทาง | คาด | ได้ | ms | ผล |
|---|---|---|---|---|---|---|
| แอดมิน | GET | /admin/analysis-results | 307 | 307 | 54 | ตรงตามกฎ |
| แอดมิน | GET | /admin/analytics | 307 | 307 | 32 | ตรงตามกฎ |
| แอดมิน | GET | /admin/articles/[slug] | 307 | 307 | 34 | ตรงตามกฎ |
| แอดมิน | GET | /admin/articles | 307 | 307 | 29 | ตรงตามกฎ |
| แอดมิน | GET | /admin/names | 307 | 307 | 34 | ตรงตามกฎ |
| แอดมิน | GET | /admin/page-traffic | 307 | 307 | 34 | ตรงตามกฎ |
| แอดมิน | GET | /admin | 307 | 307 | 31 | ตรงตามกฎ |
| แอดมิน | GET | /admin/pet-names | 307 | 307 | 24 | ตรงตามกฎ |
| แอดมิน | GET | /admin/phone-meanings | 307 | 307 | 32 | ตรงตามกฎ |
| แอดมิน | GET | /admin/premium-names | 307 | 307 | 21 | ตรงตามกฎ |
| แอดมิน | GET | /admin/pricing | 307 | 307 | 25 | ตรงตามกฎ |
| แอดมิน | GET | /admin/returning-members | 307 | 307 | 18 | ตรงตามกฎ |
| แอดมิน | GET | /admin/reviews | 307 | 307 | 24 | ตรงตามกฎ |
| แอดมิน | GET | /admin/search-console | 307 | 307 | 21 | ตรงตามกฎ |
| แอดมิน | GET | /admin/settings | 307 | 307 | 23 | ตรงตามกฎ |
| แอดมิน | GET | /admin/slips | 307 | 307 | 19 | ตรงตามกฎ |
| แอดมิน | GET | /admin/users | 307 | 307 | 24 | ตรงตามกฎ |
| แอดมิน | GET | /admin/wallpapers | 307 | 307 | 24 | ตรงตามกฎ |
| API | GET | /api/admin/analysis-results | 401 | 401 | 45 | ตรงตามกฎ |
| API | GET | /api/admin/analytics | 401 | 401 | 22 | ตรงตามกฎ |
| API | GET | /api/admin/article-images | 401 | 401 | 27 | ตรงตามกฎ |
| API | GET | /api/admin/names | 401 | 401 | 21 | ตรงตามกฎ |
| API | POST | /api/admin/names | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | GET | /api/admin/page-traffic | 401 | 401 | 29 | ตรงตามกฎ |
| API | GET | /api/admin/pet-names | 401 | 401 | 26 | ตรงตามกฎ |
| API | POST | /api/admin/pet-names | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | PATCH | /api/admin/pet-names | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | DELETE | /api/admin/pet-names | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | GET | /api/admin/premium-names | 401 | 401 | 32 | ตรงตามกฎ |
| API | POST | /api/admin/premium-names | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | PATCH | /api/admin/premium-names | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | DELETE | /api/admin/premium-names | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | GET | /api/admin/preview-content | 401 | 401 | 28 | ตรงตามกฎ |
| API | GET | /api/admin/preview-settings | 401 | 401 | 29 | ตรงตามกฎ |
| API | POST | /api/admin/pricing | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | PUT | /api/admin/pricing | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | DELETE | /api/admin/pricing | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | GET | /api/admin/returning-members | 401 | 401 | 27 | ตรงตามกฎ |
| API | POST | /api/admin/revalidate-public-names | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | GET | /api/admin/reviews | 401 | 401 | 27 | ตรงตามกฎ |
| API | PUT | /api/admin/reviews | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | DELETE | /api/admin/reviews | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | GET | /api/admin/search-console/[id] | 401 | 401 | 41 | ตรงตามกฎ |
| API | GET | /api/admin/search-console | 401 | 401 | 22 | ตรงตามกฎ |
| API | POST | /api/admin/search-console | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | POST | /api/admin/search-console/workbook | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | GET | /api/admin/slips | 401 | 401 | 35 | ตรงตามกฎ |
| API | GET | /api/admin/stats | 401 | 401 | 15 | ตรงตามกฎ |
| API | GET | /api/admin/users | 401 | 401 | 31 | ตรงตามกฎ |
| API | PUT | /api/admin/users | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | POST | /api/analytics/ingest | 403 | — | — | ข้าม ไม่ส่งคำขอ |
| API | POST | /api/analytics/page-view | 403 | — | — | ข้าม ไม่ส่งคำขอ |
| API | POST | /api/analyze-aura | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | POST | /api/analyze-palm | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | POST | /api/analyze-phone-ai | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | GET | /api/articles/views | 200 | 200 | 179 | ตรงตามกฎ |
| API | POST | /api/auth/login | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | GET | /api/auth/login | 405 | 405 | 31 | ตรงตามกฎ |
| API | POST | /api/compare-names/compare | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | GET | /api/compare-names/reports/[id] | 401 | 401 | 58 | ตรงตามกฎ |
| API | GET | /api/compare-names/reports | 401 | 401 | 29 | ตรงตามกฎ |
| API | POST | /api/compare-names/reports | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | POST | /api/credits/debit | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | GET | /api/live-stats | 200 | 200 | 409 | ตรงตามกฎ |
| API | POST | /api/member-activity | 403 | — | — | ข้าม ไม่ส่งคำขอ |
| API | POST | /api/nicknames/query | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | POST | /api/nicknames/unlock | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | GET | /api/og/[card] | 200 | 200 | 26 | ตรงตามกฎ |
| API | GET | /api/og | 200 | 200 | 38 | ตรงตามกฎ |
| API | POST | /api/pet-names/query | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | POST | /api/pet-names/unlock | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | POST | /api/premium-analysis | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | GET | /api/premium-analysis | 401 | 401 | 22 | ตรงตามกฎ |
| API | GET | /api/pricing | 200 | 200 | 40 | ตรงตามกฎ |
| API | POST | /api/public/check-nirun | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | GET | /api/public/compare-names-views | 200 | 200 | 171 | ตรงตามกฎ |
| API | GET | /api/public/home-sections | 200 | 200 | 30 | ตรงตามกฎ |
| API | GET | /api/public/name-initials/[letter] | 200 | 200 | 61 | ตรงตามกฎ |
| API | GET | /api/public/name-suggestions | 200 | 200 | 53 | ตรงตามกฎ |
| API | GET | /api/public/names | 200 | 200 | 24 | ตรงตามกฎ |
| API | GET | /api/public/nicknames | 200 | 200 | 33 | ตรงตามกฎ |
| API | GET | /api/public/popular-names | 200 | 200 | 302 | ตรงตามกฎ |
| API | GET | /api/public/premium-names | 200 | 200 | 170 | ตรงตามกฎ |
| API | GET | /api/public/stats | 200 | 200 | 28 | ตรงตามกฎ |
| API | GET | /api/public/wallpapers | 200 | 200 | 146 | ตรงตามกฎ |
| API | POST | /api/search/unlock | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | POST | /api/verify-slip | 403 | — | — | ข้าม ไม่ส่งคำขอ |
| API | POST | /api/wallpapers/download | — | — | — | ข้าม ไม่ส่งคำขอ |
| API | GET | /api/wallpapers/products | 200 | 200 | 45 | ตรงตามกฎ |
| API | POST | /api/webhook/line | 403 | — | — | ข้าม ไม่ส่งคำขอ |
| API | POST | /api/webhook/stripe | 403 | — | — | ข้าม ไม่ส่งคำขอ |
| เว็บ | GET | /auth/callback | 307 | 307 | 26 | ตรงตามกฎ |
| เว็บ | GET | /image-sitemap.xml | 200 | 200 | 828 | ตรงตามกฎ |
| เว็บ | GET | / | 200 | 200 | 70 | ตรงตามกฎ |
| เว็บ | GET | /login | 200 | 200 | 38 | ตรงตามกฎ |
| เว็บ | GET | /search | 200 | 200 | 106 | ตรงตามกฎ |
| เว็บ | GET | /premium-analysis | 200 | 200 | 44 | ตรงตามกฎ |
| เว็บ | GET | /premium-search | 200 | 200 | 48 | ตรงตามกฎ |
| เว็บ | GET | /articles | 200 | 200 | 274 | ตรงตามกฎ |
| เว็บ | GET | /shop | 200 | 200 | 44 | ตรงตามกฎ |
| เว็บ | GET | /compare-names | 200 | 200 | 89 | ตรงตามกฎ |
| เว็บ | GET | /wallpapers | 200 | 200 | 122 | ตรงตามกฎ |
| เว็บ | GET | /register | 200 | 200 | 57 | ตรงตามกฎ |
| เว็บ | GET | /history | 307 | 307 | 50 | ตรงตามกฎ |
| เว็บ | GET | /topup | 307 | 307 | 28 | ตรงตามกฎ |
| เว็บ | GET | /profile | 307 | 307 | 24 | ตรงตามกฎ |
| เว็บ | GET | /auth/update-password | 200 | 200 | 41 | ตรงตามกฎ |
| เว็บ | GET | /slip-verification | 200 | 200 | 34 | ตรงตามกฎ |
| เว็บ | GET | /sitemap.xml | 200 | 200 | 261 | ตรงตามกฎ |
| ข้อจำกัดเว็บทดลอง | GET | /api/analytics/ingest | 403 | 403 | 31 | ตรงตามกฎ |
| ข้อจำกัดเว็บทดลอง | GET | /api/analytics/page-view | 403 | 403 | 29 | ตรงตามกฎ |
| ข้อจำกัดเว็บทดลอง | GET | /api/member-activity | 403 | 403 | 27 | ตรงตามกฎ |
| ข้อจำกัดเว็บทดลอง | GET | /api/verify-slip | 403 | 403 | 19 | ตรงตามกฎ |
| แอดมิน RSC | GET | /admin.rsc | 307 | 307 | 17 | ตรงตามกฎ |
| แอดมิน RSC | GET | /admin/users.rsc | 307 | 307 | 20 | ตรงตามกฎ |
| แอดมิน RSC | GET | /admin/returning-members.rsc | 307 | 307 | 18 | ตรงตามกฎ |

ตรวจ GET 79 รายการ ไม่ตรงตามกฎ 0 รายการ ข้าม 37 รายการ

## Server Actions

แสดงรายชื่อจากซอร์สโค้ดเท่านั้น ไม่เรียกใช้งานในการตรวจครั้งนี้

- actions/checkNirunName.ts • checkNirunName
- actions/generate-palm.ts • generatePalmImageAction
- actions/revalidateArticles.ts • revalidateArticles
- actions/revalidateSettings.ts • revalidateSettings
- actions/stripe.ts • createPromptPayCheckoutSession
- actions/stripe.ts • verifyPromptPayTransaction
