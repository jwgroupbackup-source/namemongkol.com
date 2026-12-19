// Public listing fields only. Keep the curated order and original affiliate URLs.
export const shopCategories = {
    birthday: 'วันเกิด',
    numbers: 'เลข 4289',
    horses: 'ม้า 8 ตัว',
    aura: 'ออร่าและสี',
    deities: 'องค์เทพ',
    engraving: 'ชื่อและตัวอักษร',
    sim: 'เบอร์มงคล',
    wallets: 'กระเป๋าสตางค์',
} as const;

export type ShopCategory = keyof typeof shopCategories;
export type ShopProduct = {
    id: string;
    category: ShopCategory;
    art: string;
    title: string;
    detail: string;
    price: number;
    affiliate: `https://s.shopee.co.th/${string}`;
};

export const shopProducts: readonly ShopProduct[] = [
    {
        id: '28324900526', category: 'birthday', art: 'birth',
        title: 'กำไลหินตามวันเกิด', detail: 'Cherie Lucky V2',
        price: 293, affiliate: 'https://s.shopee.co.th/5qAd3b8hvN',
    },
    {
        id: '3554225426', category: 'numbers', art: 'ring-steel',
        title: 'แหวนสเตนเลส 4289 / 6395', detail: 'รุ่น SL1-4289',
        price: 77, affiliate: 'https://s.shopee.co.th/3LTI52nB45',
    },
    {
        id: '23054434227', category: 'horses', art: 'horses-canvas',
        title: 'ภาพแคนวาสม้า 8 ตัว', detail: 'ภาพพิมพ์บนผ้าใบ',
        price: 417, affiliate: 'https://s.shopee.co.th/qlx6Xohci',
    },
    {
        id: '17420058911', category: 'aura', art: 'glamor',
        title: 'กำไลหิน 7 ชนิด', detail: 'GLAMOR Colorful Stones',
        price: 299, affiliate: 'https://s.shopee.co.th/70MaRmZDcl',
    },
    {
        id: '4477506219', category: 'deities', art: 'lotus',
        title: 'จี้พระแม่ลักษมี', detail: 'รุ่น SLM-02',
        price: 129, affiliate: 'https://s.shopee.co.th/3g68TeluOB',
    },
    {
        id: '28751119763', category: 'aura', art: 'ombre',
        title: 'กำไลหิน 5 ชนิด', detail: 'Ombré',
        price: 499, affiliate: 'https://s.shopee.co.th/3VmiHLmXj6',
    },
    {
        id: '28724911594', category: 'birthday', art: 'night',
        title: 'กำไลหินพุธกลางคืน', detail: 'Cherie Lucky V2',
        price: 293, affiliate: 'https://s.shopee.co.th/5LEMSgAbwI',
    },
    {
        id: '2851987696', category: 'birthday', art: 'memoire',
        title: 'กำไลหินประจำวันเกิด', detail: 'MEMOIRE • เลือกได้ 7 วัน',
        price: 250, affiliate: 'https://s.shopee.co.th/5VXmez9ybL',
    },
    {
        id: '20475868239', category: 'birthday', art: 'mini',
        title: 'กำไลหินตามวันเกิด', detail: 'เม็ดเล็ก 4 มม.',
        price: 184, affiliate: 'https://s.shopee.co.th/6L6teW6nuW',
    },
    {
        id: '25131271369', category: 'engraving', art: 'engraved',
        title: 'สร้อยข้อมือผู้ชาย', detail: 'สลักชื่อหรือตัวเลขได้',
        price: 699, affiliate: 'https://s.shopee.co.th/6VQJqp6AZZ',
    },
    {
        id: '5800626830', category: 'sim', art: 'sim-68',
        title: 'ซิม AIS 12Call', detail: 'SNS 68 XX9',
        price: 99, affiliate: 'https://s.shopee.co.th/907epZJLWy',
    },
    {
        id: '29695765042', category: 'sim', art: 'sim-09889',
        title: 'ซิม AIS เติมเงิน', detail: 'กลุ่มเลข 09889 ชุด 1',
        price: 699, affiliate: 'https://s.shopee.co.th/9AR51sIiC1',
    },
    {
        id: '10802289551', category: 'deities', art: 'lotus-plate',
        title: 'แผ่นโลหะพระแม่ลักษมี', detail: 'รุ่น 1704',
        price: 66, affiliate: 'https://s.shopee.co.th/1BOnV9nQwo',
    },
    {
        id: '18768438082', category: 'deities', art: 'guardian',
        title: 'จี้ท้าวเวสสุวรรณ', detail: 'ขนาดจิ๋ว',
        price: 120, affiliate: 'https://s.shopee.co.th/115NIqo4Hn',
    },
    {
        id: '23731816461', category: 'wallets', art: 'wallet-long',
        title: 'กระเป๋าสตางค์ใบยาว', detail: 'Katoshop • 7 สี',
        price: 97, affiliate: 'https://s.shopee.co.th/9KkVEBI4r0',
    },
    {
        id: '22640605836', category: 'wallets', art: 'wallet-small',
        title: 'กระเป๋าสตางค์ 10 สี', detail: 'รุ่น C368-1',
        price: 35, affiliate: 'https://s.shopee.co.th/9pglp6GAq5',
    },
    {
        id: '49308252282', category: 'wallets', art: 'wallet-zip',
        title: 'กระเป๋าสตางค์รับทรัพย์', detail: 'ใบยาวรุ่น A',
        price: 259, affiliate: 'https://s.shopee.co.th/9V3vQUHRW3',
    },
    {
        id: '19193149807', category: 'horses', art: 'horses-frame',
        title: 'ภาพแคนวาสม้า 8 ตัว', detail: 'พร้อมกรอบ',
        price: 553, affiliate: 'https://s.shopee.co.th/LpgVcqbdb',
    },
    {
        id: '3909383633', category: 'horses', art: 'horses-print',
        title: 'โปสเตอร์ม้ามงคล 8 ตัว', detail: 'ภาพพิมพ์ติดผนัง',
        price: 79, affiliate: 'https://s.shopee.co.th/gSWuEpKxh',
    },
    {
        id: '9611280630', category: 'numbers', art: 'ring-silver',
        title: 'แหวนเงิน 4289 / 6395', detail: 'รุ่น RB1-4289',
        price: 1160, affiliate: 'https://s.shopee.co.th/3qPYfxlH3C',
    },
];
