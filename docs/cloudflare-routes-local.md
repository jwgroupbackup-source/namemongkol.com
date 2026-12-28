# ผลตรวจเส้นทางแบบผู้เยี่ยมชม บนเครื่อง

ตรวจเมื่อ 2026-12-28T06:49:35.776Z • คอลัมน์เวลารวมการอ่านข้อมูลหนึ่งคำขอ หน่วยมิลลิวินาที

ตรวจสิทธิ์และสถานะ HTTP ก่อนล็อกอิน 401/403/405 ที่ตรงกับกฎแสดงว่าการป้องกันทำงาน ยังต้องตรวจการใช้งานจริงเมื่อเปิดบริการ ส่วน 307 ต้องกลับไปหน้าเข้าสู่ระบบ

| กลุ่ม | วิธี | เส้นทาง | คาด | ได้ | ms | ผล |
|---|---|---|---|---|---|---|
| แอดมิน | GET | /admin/analysis-results | 403 | 403 | 15 | ตรงตามกฎ |
| แอดมิน | GET | /admin/analytics | 307 | 307 | 16 | ตรงตามกฎ |
| แอดมิน | GET | /admin/articles/[slug] | 403 | 403 | 14 | ตรงตามกฎ |
| แอดมิน | GET | /admin/articles | 307 | 307 | 30 | ตรงตามกฎ |
| แอดมิน | GET | /admin/names | 307 | 307 | 18 | ตรงตามกฎ |
| แอดมิน | GET | /admin/page-traffic | 403 | 403 | 14 | ตรงตามกฎ |
| แอดมิน | GET | /admin | 307 | 307 | 15 | ตรงตามกฎ |
| แอดมิน | GET | /admin/pet-names | 307 | 307 | 15 | ตรงตามกฎ |
| แอดมิน | GET | /admin/phone-meanings | 307 | 307 | 16 | ตรงตามกฎ |
| แอดมิน | GET | /admin/premium-names | 307 | 307 | 14 | ตรงตามกฎ |
| แอดมิน | GET | /admin/pricing | 307 | 307 | 14 | ตรงตามกฎ |
| แอดมิน | GET | /admin/returning-members | 403 | 403 | 14 | ตรงตามกฎ |
| แอดมิน | GET | /admin/reviews | 403 | 403 | 16 | ตรงตามกฎ |
| แอดมิน | GET | /admin/search-console | 403 | 403 | 15 | ตรงตามกฎ |
| แอดมิน | GET | /admin/settings | 307 | 307 | 17 | ตรงตามกฎ |
| แอดมิน | GET | /admin/slips | 403 | 403 | 16 | ตรงตามกฎ |
| แอดมิน | GET | /admin/users | 307 | 307 | 16 | ตรงตามกฎ |
| แอดมิน | GET | /admin/wallpapers | 307 | 307 | 16 | ตรงตามกฎ |
| API | GET | /api/admin/analysis-results | 403 | 403 | 13 | ตรงตามกฎ |
| API | GET | /api/admin/analytics | 401 | 401 | 18 | ตรงตามกฎ |
| API | GET | /api/admin/article-images | 401 | 401 | 15 | ตรงตามกฎ |
| API | GET | /api/admin/names | 401 | 401 | 16 | ตรงตามกฎ |
| API | POST | /api/admin/names | 405 | 405 | 33 | ตรงตามกฎ |
| API | GET | /api/admin/page-traffic | 403 | 403 | 13 | ตรงตามกฎ |
| API | GET | /api/admin/pet-names | 401 | 401 | 19 | ตรงตามกฎ |
| API | POST | /api/admin/pet-names | 405 | 405 | 29 | ตรงตามกฎ |
| API | PATCH | /api/admin/pet-names | 405 | 405 | 28 | ตรงตามกฎ |
| API | DELETE | /api/admin/pet-names | 405 | 405 | 28 | ตรงตามกฎ |
| API | GET | /api/admin/premium-names | 401 | 401 | 17 | ตรงตามกฎ |
| API | POST | /api/admin/premium-names | 405 | 405 | 29 | ตรงตามกฎ |
| API | PATCH | /api/admin/premium-names | 405 | 405 | 23 | ตรงตามกฎ |
| API | DELETE | /api/admin/premium-names | 405 | 405 | 30 | ตรงตามกฎ |
| API | GET | /api/admin/preview-content | 401 | 401 | 18 | ตรงตามกฎ |
| API | GET | /api/admin/preview-settings | 401 | 401 | 25 | ตรงตามกฎ |
| API | POST | /api/admin/pricing | 405 | 405 | 34 | ตรงตามกฎ |
| API | PUT | /api/admin/pricing | 405 | 405 | 32 | ตรงตามกฎ |
| API | DELETE | /api/admin/pricing | 405 | 405 | 31 | ตรงตามกฎ |
| API | GET | /api/admin/returning-members | 403 | 403 | 16 | ตรงตามกฎ |
| API | POST | /api/admin/revalidate-public-names | 405 | 405 | 32 | ตรงตามกฎ |
| API | GET | /api/admin/reviews | 403 | 403 | 20 | ตรงตามกฎ |
| API | PUT | /api/admin/reviews | 405 | 405 | 26 | ตรงตามกฎ |
| API | DELETE | /api/admin/reviews | 405 | 405 | 30 | ตรงตามกฎ |
| API | GET | /api/admin/search-console/[id] | 403 | 403 | 18 | ตรงตามกฎ |
| API | GET | /api/admin/search-console | 403 | 403 | 22 | ตรงตามกฎ |
| API | POST | /api/admin/search-console | 405 | 405 | 34 | ตรงตามกฎ |
| API | POST | /api/admin/search-console/workbook | 405 | 405 | 31 | ตรงตามกฎ |
| API | GET | /api/admin/slips | 403 | 403 | 14 | ตรงตามกฎ |
| API | GET | /api/admin/stats | 401 | 401 | 19 | ตรงตามกฎ |
| API | GET | /api/admin/users | 401 | 401 | 18 | ตรงตามกฎ |
| API | PUT | /api/admin/users | 405 | 405 | 28 | ตรงตามกฎ |
| API | POST | /api/analytics/ingest | 405 | 405 | 29 | ตรงตามกฎ |
| API | POST | /api/analytics/page-view | 405 | 405 | 31 | ตรงตามกฎ |
| API | POST | /api/analyze-aura | 401 | 401 | 39 | ตรงตามกฎ |
| API | POST | /api/analyze-palm | 401 | 401 | 40 | ตรงตามกฎ |
| API | POST | /api/analyze-phone-ai | 401 | 401 | 39 | ตรงตามกฎ |
| API | GET | /api/articles/views | 200 | 200 | 150 | ตรงตามกฎ |
| API | POST | /api/auth/login | 400 | 400 | 24 | ตรงตามกฎ |
| API | GET | /api/auth/login | 403 | 403 | 14 | ตรงตามกฎ |
| API | POST | /api/compare-names/compare | 200 | 200 | 19 | ตรงตามกฎ |
| API | GET | /api/compare-names/reports/[id] | 401 | 401 | 16 | ตรงตามกฎ |
| API | GET | /api/compare-names/reports | 401 | 401 | 15 | ตรงตามกฎ |
| API | POST | /api/compare-names/reports | 401 | 401 | 26 | ตรงตามกฎ |
| API | POST | /api/credits/debit | 400 | 400 | 28 | ตรงตามกฎ |
| API | GET | /api/live-stats | 200 | 200 | 206 | ตรงตามกฎ |
| API | POST | /api/member-activity | 405 | 405 | 27 | ตรงตามกฎ |
| API | POST | /api/nicknames/query | 200 | 200 | 22 | ตรงตามกฎ |
| API | POST | /api/nicknames/unlock | 400 | 400 | 21 | ตรงตามกฎ |
| API | GET | /api/og/[card] | 200 | 200 | 18 | ตรงตามกฎ |
| API | GET | /api/og | 200 | 200 | 19 | ตรงตามกฎ |
| API | POST | /api/pet-names/query | 200 | 200 | 29 | ตรงตามกฎ |
| API | POST | /api/pet-names/unlock | 400 | 400 | 21 | ตรงตามกฎ |
| API | POST | /api/premium-analysis | 401 | 401 | 35 | ตรงตามกฎ |
| API | GET | /api/premium-analysis | 401 | 401 | 20 | ตรงตามกฎ |
| API | GET | /api/pricing | 200 | 200 | 21 | ตรงตามกฎ |
| API | POST | /api/public/check-nirun | 200 | 200 | 23 | ตรงตามกฎ |
| API | GET | /api/public/compare-names-views | 200 | 200 | 151 | ตรงตามกฎ |
| API | GET | /api/public/home-sections | 200 | 200 | 23 | ตรงตามกฎ |
| API | GET | /api/public/name-initials/[letter] | 200 | 200 | 25 | ตรงตามกฎ |
| API | GET | /api/public/name-suggestions | 200 | 200 | 38 | ตรงตามกฎ |
| API | GET | /api/public/names | 200 | 200 | 30 | ตรงตามกฎ |
| API | GET | /api/public/nicknames | 200 | 200 | 19 | ตรงตามกฎ |
| API | GET | /api/public/popular-names | 200 | 200 | 184 | ตรงตามกฎ |
| API | GET | /api/public/premium-names | 200 | 200 | 103 | ตรงตามกฎ |
| API | GET | /api/public/stats | 200 | 200 | 47 | ตรงตามกฎ |
| API | GET | /api/public/wallpapers | 200 | 200 | 152 | ตรงตามกฎ |
| API | POST | /api/search/unlock | 400 | 400 | 23 | ตรงตามกฎ |
| API | POST | /api/verify-slip | 405 | 405 | 31 | ตรงตามกฎ |
| API | POST | /api/wallpapers/download | 401 | 401 | 31 | ตรงตามกฎ |
| API | GET | /api/wallpapers/products | 200 | 200 | 20 | ตรงตามกฎ |
| API | POST | /api/webhook/line | 405 | 405 | 29 | ตรงตามกฎ |
| API | POST | /api/webhook/stripe | 405 | 405 | 29 | ตรงตามกฎ |
| เว็บ | GET | /auth/callback | 307 | 307 | 20 | ตรงตามกฎ |
| เว็บ | GET | /image-sitemap.xml | 200 | 200 | 899 | ตรงตามกฎ |
| เว็บ | GET | / | 200 | 200 | 25 | ตรงตามกฎ |
| เว็บ | GET | /login | 200 | 200 | 20 | ตรงตามกฎ |
| เว็บ | GET | /search | 200 | 200 | 29 | ตรงตามกฎ |
| เว็บ | GET | /premium-analysis | 200 | 200 | 16 | ตรงตามกฎ |
| เว็บ | GET | /premium-search | 200 | 200 | 17 | ตรงตามกฎ |
| เว็บ | GET | /articles | 200 | 200 | 79 | ตรงตามกฎ |
| เว็บ | GET | /shop | 200 | 200 | 16 | ตรงตามกฎ |
| เว็บ | GET | /compare-names | 200 | 200 | 40 | ตรงตามกฎ |
| เว็บ | GET | /wallpapers | 200 | 200 | 71 | ตรงตามกฎ |
| เว็บ | GET | /register | 403 | 403 | 12 | ตรงตามกฎ |
| เว็บ | GET | /history | 403 | 403 | 16 | ตรงตามกฎ |
| เว็บ | GET | /topup | 403 | 403 | 20 | ตรงตามกฎ |
| เว็บ | GET | /profile | 403 | 403 | 18 | ตรงตามกฎ |
| เว็บ | GET | /auth/update-password | 403 | 403 | 17 | ตรงตามกฎ |
| เว็บ | GET | /slip-verification | 403 | 403 | 15 | ตรงตามกฎ |
| เว็บ | GET | /sitemap.xml | 200 | 200 | 222 | ตรงตามกฎ |

## Server Actions

Worker ทดลองปิด Next-Action ทั้งหมด ทดสอบการปฏิเสธแยกในชุด smoke test

- actions/checkNirunName.ts • checkNirunName
- actions/generate-palm.ts • generatePalmImageAction
- actions/revalidateArticles.ts • revalidateArticles
- actions/revalidateSettings.ts • revalidateSettings
- actions/stripe.ts • createPromptPayCheckoutSession
- actions/stripe.ts • verifyPromptPayTransaction
