# ผลตรวจเส้นทางแบบผู้เยี่ยมชม บน Worker ทดลอง

ตรวจเมื่อ 2026-12-28T03:38:36.625Z • คอลัมน์เวลารวมการอ่านข้อมูลหนึ่งคำขอ หน่วยมิลลิวินาที

ตรวจสิทธิ์และสถานะ HTTP ก่อนล็อกอิน 401/403/405 ที่ตรงกับกฎแสดงว่าการป้องกันทำงาน ยังต้องตรวจการใช้งานจริงเมื่อเปิดบริการ ส่วน 307 ต้องกลับไปหน้าเข้าสู่ระบบ

| กลุ่ม | วิธี | เส้นทาง | คาด | ได้ | ms | ผล |
|---|---|---|---|---|---|---|
| แอดมิน | GET | /admin/analysis-results | 403 | 403 | 387 | ตรงตามกฎ |
| แอดมิน | GET | /admin/analytics | 307 | 307 | 22 | ตรงตามกฎ |
| แอดมิน | GET | /admin/articles/[slug] | 403 | 403 | 20 | ตรงตามกฎ |
| แอดมิน | GET | /admin/articles | 307 | 307 | 44 | ตรงตามกฎ |
| แอดมิน | GET | /admin/names | 307 | 307 | 28 | ตรงตามกฎ |
| แอดมิน | GET | /admin/page-traffic | 403 | 403 | 20 | ตรงตามกฎ |
| แอดมิน | GET | /admin | 307 | 307 | 18 | ตรงตามกฎ |
| แอดมิน | GET | /admin/pet-names | 307 | 307 | 27 | ตรงตามกฎ |
| แอดมิน | GET | /admin/phone-meanings | 307 | 307 | 20 | ตรงตามกฎ |
| แอดมิน | GET | /admin/premium-names | 307 | 307 | 18 | ตรงตามกฎ |
| แอดมิน | GET | /admin/pricing | 307 | 307 | 51 | ตรงตามกฎ |
| แอดมิน | GET | /admin/returning-members | 403 | 403 | 24 | ตรงตามกฎ |
| แอดมิน | GET | /admin/reviews | 403 | 403 | 20 | ตรงตามกฎ |
| แอดมิน | GET | /admin/search-console | 403 | 403 | 29 | ตรงตามกฎ |
| แอดมิน | GET | /admin/settings | 307 | 307 | 16 | ตรงตามกฎ |
| แอดมิน | GET | /admin/slips | 403 | 403 | 29 | ตรงตามกฎ |
| แอดมิน | GET | /admin/users | 307 | 307 | 26 | ตรงตามกฎ |
| แอดมิน | GET | /admin/wallpapers | 307 | 307 | 321 | ตรงตามกฎ |
| API | GET | /api/admin/analysis-results | 403 | 403 | 19 | ตรงตามกฎ |
| API | GET | /api/admin/analytics | 401 | 401 | 21 | ตรงตามกฎ |
| API | GET | /api/admin/article-images | 401 | 401 | 39 | ตรงตามกฎ |
| API | GET | /api/admin/names | 401 | 401 | 18 | ตรงตามกฎ |
| API | POST | /api/admin/names | 405 | — | — | ดูผลในเครื่อง |
| API | GET | /api/admin/page-traffic | 403 | 403 | 25 | ตรงตามกฎ |
| API | GET | /api/admin/pet-names | 401 | 401 | 26 | ตรงตามกฎ |
| API | POST | /api/admin/pet-names | 405 | — | — | ดูผลในเครื่อง |
| API | PATCH | /api/admin/pet-names | 405 | — | — | ดูผลในเครื่อง |
| API | DELETE | /api/admin/pet-names | 405 | — | — | ดูผลในเครื่อง |
| API | GET | /api/admin/premium-names | 401 | 401 | 17 | ตรงตามกฎ |
| API | POST | /api/admin/premium-names | 405 | — | — | ดูผลในเครื่อง |
| API | PATCH | /api/admin/premium-names | 405 | — | — | ดูผลในเครื่อง |
| API | DELETE | /api/admin/premium-names | 405 | — | — | ดูผลในเครื่อง |
| API | GET | /api/admin/preview-content | 401 | 401 | 17 | ตรงตามกฎ |
| API | GET | /api/admin/preview-settings | 401 | 401 | 14 | ตรงตามกฎ |
| API | POST | /api/admin/pricing | 405 | — | — | ดูผลในเครื่อง |
| API | PUT | /api/admin/pricing | 405 | — | — | ดูผลในเครื่อง |
| API | DELETE | /api/admin/pricing | 405 | — | — | ดูผลในเครื่อง |
| API | GET | /api/admin/returning-members | 403 | 403 | 368 | ตรงตามกฎ |
| API | POST | /api/admin/revalidate-public-names | 405 | — | — | ดูผลในเครื่อง |
| API | GET | /api/admin/reviews | 403 | 403 | 32 | ตรงตามกฎ |
| API | PUT | /api/admin/reviews | 405 | — | — | ดูผลในเครื่อง |
| API | DELETE | /api/admin/reviews | 405 | — | — | ดูผลในเครื่อง |
| API | GET | /api/admin/search-console/[id] | 403 | 403 | 19 | ตรงตามกฎ |
| API | GET | /api/admin/search-console | 403 | 403 | 266 | ตรงตามกฎ |
| API | POST | /api/admin/search-console | 405 | — | — | ดูผลในเครื่อง |
| API | POST | /api/admin/search-console/workbook | 405 | — | — | ดูผลในเครื่อง |
| API | GET | /api/admin/slips | 403 | 403 | 15 | ตรงตามกฎ |
| API | GET | /api/admin/stats | 401 | 401 | 17 | ตรงตามกฎ |
| API | GET | /api/admin/users | 401 | 401 | 14 | ตรงตามกฎ |
| API | PUT | /api/admin/users | 405 | — | — | ดูผลในเครื่อง |
| API | POST | /api/analytics/ingest | 405 | — | — | ดูผลในเครื่อง |
| API | POST | /api/analytics/page-view | 405 | — | — | ดูผลในเครื่อง |
| API | POST | /api/analyze-aura | 405 | — | — | ดูผลในเครื่อง |
| API | POST | /api/analyze-palm | 405 | — | — | ดูผลในเครื่อง |
| API | POST | /api/analyze-phone-ai | 405 | — | — | ดูผลในเครื่อง |
| API | GET | /api/articles/views | 200 | 200 | 161 | ตรงตามกฎ |
| API | POST | /api/auth/login | 400 | — | — | ดูผลในเครื่อง |
| API | GET | /api/auth/login | 403 | 403 | 15 | ตรงตามกฎ |
| API | POST | /api/compare-names/compare | 200 | — | — | ดูผลในเครื่อง |
| API | GET | /api/compare-names/reports/[id] | 401 | 401 | 39 | ตรงตามกฎ |
| API | GET | /api/compare-names/reports | 401 | 401 | 35 | ตรงตามกฎ |
| API | POST | /api/compare-names/reports | 405 | — | — | ดูผลในเครื่อง |
| API | GET | /api/live-stats | 200 | 200 | 345 | ตรงตามกฎ |
| API | POST | /api/member-activity | 405 | — | — | ดูผลในเครื่อง |
| API | POST | /api/nicknames/query | 200 | — | — | ดูผลในเครื่อง |
| API | POST | /api/nicknames/unlock | 405 | — | — | ดูผลในเครื่อง |
| API | GET | /api/og/[card] | 200 | 200 | 69 | ตรงตามกฎ |
| API | GET | /api/og | 200 | 200 | 59 | ตรงตามกฎ |
| API | POST | /api/pet-names/query | 200 | — | — | ดูผลในเครื่อง |
| API | POST | /api/pet-names/unlock | 405 | — | — | ดูผลในเครื่อง |
| API | POST | /api/premium-analysis | 401 | — | — | ดูผลในเครื่อง |
| API | GET | /api/premium-analysis | 401 | 401 | 85 | ตรงตามกฎ |
| API | GET | /api/pricing | 200 | 200 | 419 | ตรงตามกฎ |
| API | POST | /api/public/check-nirun | 200 | — | — | ดูผลในเครื่อง |
| API | GET | /api/public/compare-names-views | 200 | 200 | 123 | ตรงตามกฎ |
| API | GET | /api/public/home-sections | 200 | 200 | 22 | ตรงตามกฎ |
| API | GET | /api/public/name-initials/[letter] | 200 | 200 | 19 | ตรงตามกฎ |
| API | GET | /api/public/name-suggestions | 200 | 200 | 22 | ตรงตามกฎ |
| API | GET | /api/public/names | 200 | 200 | 27 | ตรงตามกฎ |
| API | GET | /api/public/nicknames | 200 | 200 | 32 | ตรงตามกฎ |
| API | GET | /api/public/popular-names | 200 | 200 | 134 | ตรงตามกฎ |
| API | GET | /api/public/premium-names | 200 | 200 | 4516 | ตรงตามกฎ |
| API | GET | /api/public/stats | 200 | 200 | 17 | ตรงตามกฎ |
| API | POST | /api/search/unlock | 400 | — | — | ดูผลในเครื่อง |
| API | POST | /api/verify-slip | 405 | — | — | ดูผลในเครื่อง |
| API | POST | /api/wallpapers/download | 405 | — | — | ดูผลในเครื่อง |
| API | GET | /api/wallpapers/products | 403 | 403 | 275 | ตรงตามกฎ |
| API | POST | /api/webhook/line | 405 | — | — | ดูผลในเครื่อง |
| API | POST | /api/webhook/stripe | 405 | — | — | ดูผลในเครื่อง |
| เว็บ | GET | /auth/callback | 307 | 307 | 18 | ตรงตามกฎ |
| เว็บ | GET | /image-sitemap.xml | 200 | 200 | 54 | ตรงตามกฎ |
| เว็บ | GET | / | 200 | 200 | 29 | ตรงตามกฎ |
| เว็บ | GET | /login | 200 | 200 | 22 | ตรงตามกฎ |
| เว็บ | GET | /search | 200 | 200 | 48 | ตรงตามกฎ |
| เว็บ | GET | /premium-analysis | 200 | 200 | 161 | ตรงตามกฎ |
| เว็บ | GET | /premium-search | 200 | 200 | 29 | ตรงตามกฎ |
| เว็บ | GET | /articles | 200 | 200 | 175 | ตรงตามกฎ |
| เว็บ | GET | /shop | 200 | 200 | 119 | ตรงตามกฎ |
| เว็บ | GET | /compare-names | 200 | 200 | 58 | ตรงตามกฎ |
| เว็บ | GET | /wallpapers | 200 | 200 | 40 | ตรงตามกฎ |
| เว็บ | GET | /register | 403 | 403 | 12 | ตรงตามกฎ |
| เว็บ | GET | /history | 403 | 403 | 15 | ตรงตามกฎ |
| เว็บ | GET | /topup | 403 | 403 | 11 | ตรงตามกฎ |
| เว็บ | GET | /profile | 403 | 403 | 23 | ตรงตามกฎ |
| เว็บ | GET | /auth/update-password | 403 | 403 | 14 | ตรงตามกฎ |
| เว็บ | GET | /slip-verification | 403 | 403 | 11 | ตรงตามกฎ |
| เว็บ | GET | /sitemap.xml | 200 | 200 | 393 | ตรงตามกฎ |

## Server Actions

Worker ทดลองปิด Next-Action ทั้งหมด ทดสอบการปฏิเสธแยกในชุด smoke test

- actions/checkNirunName.ts • checkNirunName
- actions/generate-palm.ts • generatePalmImageAction
- actions/revalidateArticles.ts • revalidateArticles
- actions/revalidateSettings.ts • revalidateSettings
- actions/stripe.ts • createPromptPayCheckoutSession
- actions/stripe.ts • verifyPromptPayTransaction
