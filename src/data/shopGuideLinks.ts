import type { ShopCategory } from './shopProducts';

// Keep this small. Recommendation widgets also use these links on client pages.
export const shopGuideLinks = {
    birthday: { slug: 'birthstone-bracelets', label: 'กำไลหินตามวันเกิด' },
    numbers: { slug: 'lucky-rings', label: 'แหวนเลข 4289 และ 6395' },
    wallets: { slug: 'lucky-wallets', label: 'สีกระเป๋าสตางค์' },
    sim: { slug: 'lucky-sim', label: 'ซิมเบอร์มงคล AIS' },
    aura: { slug: 'aura-bracelets', label: 'กำไลหินเสริมออร่า' },
    engraving: { slug: 'engraved-bracelets', label: 'สร้อยข้อมือสลักชื่อ' },
    deities: { slug: 'sacred-charms', label: 'จี้และแผ่นโลหะมงคล' },
    horses: { slug: 'eight-horses', label: 'ภาพม้า 8 ตัว' },
} as const satisfies Record<ShopCategory, { slug: string; label: string }>;

export type ShopGuideSlug = (typeof shopGuideLinks)[ShopCategory]['slug'];
