import { shopProducts } from '@/data/shopProducts';
import type { DayKey } from '@/types';

export type RecommendationPlacement =
    | 'search' | 'premium_search' | 'name_check' | 'home_result'
    | 'generator' | 'name_analysis' | 'premium_analysis' | 'comparison'
    | 'birthday' | 'name_article' | 'phone_form' | 'phone_result' | 'phone_article';

export type RecommendationContext = {
    placement: RecommendationPlacement;
    day?: string;
    gender?: string;
};

const productsById = new Map(shopProducts.map(product => [product.id, product]));
const cherie = '28324900526';
const wednesdayNight = '28724911594';
const memoire = '2851987696';
const smallBeads = '20475868239';
const engraved = '25131271369';
const ring = '3554225426';
const longWallet = '23731816461';
const pastelWallet = '22640605836';
const luckyWallet = '49308252282';

// Match the colours on the actual covers. The small-bead cover explicitly says Sunday.
const variants = {
    sunday: ['วันอาทิตย์', 'แดงสลับน้ำตาลทอง', smallBeads, 'หรือเลือกกำไลเม็ดเล็กขนาด 3–4 มม.'],
    monday: ['วันจันทร์', 'เหลืองน้ำผึ้งสลับขาว', longWallet, 'เข้ากับกระเป๋าสีเหลือง'],
    tuesday: ['วันอังคาร', 'ชมพูอ่อน', pastelWallet, 'เข้ากับกระเป๋าสีชมพูพาสเทล'],
    wednesday: ['วันพุธกลางวัน', 'เขียวอ่อนสลับเขียวเข้ม', longWallet, 'เข้ากับกระเป๋าสีเขียวมิ้นต์'],
    wednesday_night: ['วันพุธกลางคืน', 'ดำสลับเทา', pastelWallet, 'เข้ากับกระเป๋าสีดำ'],
    thursday: ['วันพฤหัสบดี', 'ส้มอิฐ', luckyWallet, 'เข้ากับกระเป๋าสีส้ม'],
    friday: ['วันศุกร์', 'ฟ้าอ่อน', pastelWallet, 'เข้ากับกระเป๋าสีฟ้าหม่น'],
    saturday: ['วันเสาร์', 'ม่วงสลับสีทอง', luckyWallet, 'เข้ากับกระเป๋าสีม่วง'],
} satisfies Record<DayKey, [label: string, color: string, companion: string, pairing: string]>;

function selectPair(first: string, second: string) {
    return [first, second].flatMap(id => productsById.get(id) ?? []);
}

export function getShopRecommendations({ placement, day, gender }: RecommendationContext) {
    if (placement === 'phone_form' || placement === 'phone_result' || placement === 'phone_article') {
        return {
            title: 'ซิมเบอร์มงคล AIS',
            hint: 'เช็กเบอร์ที่ยังว่างและแพ็กเกจกับร้าน แล้วนำเบอร์ที่สนใจมาวิเคราะห์ก่อนตัดสินใจ',
            products: shopProducts.filter(product => product.category === 'sim').slice(0, 2),
        };
    }

    const female = gender === 'female' || gender === 'girls';
    const male = gender === 'male' || gender === 'boys';
    const audience = female ? 'ผู้หญิง' : male ? 'ผู้ชาย' : '';
    const variant = day && Object.hasOwn(variants, day) ? variants[day as DayKey] : undefined;

    if (variant) {
        const [label, color, companion, pairing] = variant;
        const night = day === 'wednesday_night';
        // The seven-day MEMOIRE listing doesn't distinguish Wednesday night.
        const [extra, suggestion] = male
            ? [engraved, 'หรือเลือกสร้อยข้อมือสลักชื่อที่ชอบ']
            : female || night ? [companion, pairing] : [memoire, 'หรือเลือกกำไล MEMOIRE ตามวันเกิด'];
        const premium = placement === 'premium_analysis';
        return {
            prefix: premium ? undefined : 'ของมงคลสำหรับ',
            title: premium
                ? `ของมงคลตามวันทักษา · ${label}`
                : `${audience ? audience + 'ที่' : 'คน'}เกิด${label}`,
            hint: `กำไล Cherie Lucky รุ่น${label}โทนสี${color} ${suggestion}`,
            products: selectPair(night ? wednesdayNight : cherie, extra),
        };
    }

    if (placement === 'generator' || placement === 'name_analysis' || male) {
        return {
            title: 'ของที่ระลึกสำหรับชื่อที่ชอบ',
            hint: 'สร้อยข้อมือสั่งสลักชื่อหรือตัวเลขได้ ตรวจตัวสะกดและขนาดกับร้านก่อนสั่ง',
            products: selectPair(engraved, male ? ring : cherie),
        };
    }

    return {
        title: female ? 'กำไลหินสำหรับผู้หญิง' : 'เลือกกำไลตามวันเกิด',
        hint: 'เลือกรุ่นตามวันเกิดและตรวจขนาดข้อมือกับร้านก่อนสั่ง',
        products: selectPair(cherie, memoire),
    };
}
