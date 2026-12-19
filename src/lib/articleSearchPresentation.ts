type ArticlePreview = {
    slug: string;
    title: string;
    excerpt: string;
    content?: string;
    metaTitle?: string;
    metaDescription?: string;
};

// The detail page displays the excerpt above the article body. Keep the same
// lead on cards without injecting a second intro or changing any TOC anchors.
type SearchCopy = Pick<ArticlePreview, 'title'> & Partial<Pick<ArticlePreview, 'excerpt' | 'metaTitle' | 'metaDescription'>>;

const searchCopy = new Map<string, SearchCopy>([
    ['lucky-numbers-2569-guide', {
        title: 'เลขมงคลตามวันเกิด 2569 ทั้ง 7 วัน แยกพุธกลางวันและกลางคืน',
        metaTitle: 'เลขมงคลตามวันเกิด 2569 คู่เลขแนะนำและเลขกาลกิณีทั้ง 7 วัน',
        excerpt: 'ตามความเชื่อในคู่มือนี้ คนเกิดวันจันทร์ใช้คู่เลข 24, 42, 56 หรือ 65 และเลี่ยงเลข 1 ส่วนคนเกิดวันพุธให้เลือกดูตามช่วงเวลาเกิด เพราะกลางวันกับกลางคืนใช้เลขคนละชุด',
        metaDescription: 'เช็กคู่เลขมงคลและเลขกาลกิณีตามวันเกิดทั้ง 7 วัน แยกพุธกลางวันกับกลางคืน พร้อมตัวอย่างคู่เลขและความหมายตามความเชื่อเรื่องงาน เงิน และความรัก',
    }],
    ['naming-style-evolution-5-generations', {
        title: 'จากสมชายถึงเอวา ชื่อคนไทย 5 รุ่นเปลี่ยนไปอย่างไร',
        metaTitle: 'ชื่อคนไทย 5 รุ่น จาก Baby Boomer ถึง Gen Alpha พร้อมตัวอย่าง',
        excerpt: '“สมชาย” และ “พรพรรณ” เป็นตัวอย่างชื่อรุ่น Baby Boomer ส่วน “เอวา” และ “สกาย” เป็นตัวอย่างชื่อรุ่น Gen Alpha ลองเทียบทั้งเสียงเรียกและความหมายที่แต่ละรุ่นให้ความสำคัญ',
        metaDescription: 'เปรียบเทียบสไตล์การตั้งชื่อลูกของ Baby Boomer, Gen X, Gen Y, Gen Z และ Gen Alpha ผ่านตัวอย่างชื่อไทยและตารางสรุปความนิยมของแต่ละรุ่น',
    }],
    ['boy-names-2569-50-auspicious', {
        title: '50 ชื่อลูกชายมงคล 2569 พร้อมความหมายและผลรวมเลขศาสตร์',
        excerpt: 'ถ้าชอบชื่อที่ขึ้นต้นด้วย “ธน” ลองเทียบ “ธนเดช” ที่สื่อถึงอำนาจกับ “ธนกร” ที่หมายถึงผู้สร้างทรัพย์ แล้วอ่านแต่ละชื่อพร้อมนามสกุลเพื่อฟังว่าชื่อไหนเรียกคล่องกว่า',
        metaDescription: 'เลือกชื่อลูกชายจาก 50 ชื่อ เช่น ธนเดช ธนกร และกฤติน ดูความหมายและผลรวมเลขศาสตร์รายชื่อ พร้อมวิธีตรวจชื่อที่ชอบกับนามสกุลจริง',
    }],
    ['girl-names-2569-50-auspicious', {
        title: '50 ชื่อลูกสาวมงคล 2569 พร้อมความหมายและผลรวมเลขศาสตร์',
        excerpt: 'ถ้าชอบชื่อสั้นสองพยางค์ ลองเริ่มที่ “มิรา” หรือ “ลิตา” ทั้งสองชื่อลงท้ายด้วยเสียงอา แต่ “มิรา” สื่อถึงทะเล ส่วน “ลิตา” สื่อถึงความน่ารักงดงาม',
        metaDescription: 'รวม 50 ชื่อลูกสาวพร้อมความหมายและผลรวมเลขศาสตร์ ตั้งแต่ชื่อสั้นอย่างมิราและลิตาไปจนถึงพิชญ์สินี พร้อมวิธีตรวจชื่อที่เลือกกับนามสกุล',
    }],
    ['history-of-thai-naming-tradition', {
        title: 'ประวัติการตั้งชื่อไทย 3 ยุค จากทักษาปกรณ์ถึงเลขศาสตร์',
        excerpt: 'ทักษาปกรณ์ใช้วันเกิดเป็นเกณฑ์เลือกอักษร ส่วนเลขศาสตร์แปลงตัวอักษรเป็นตัวเลขแล้วหาผลรวม ย้อนดูว่าการเริ่มใช้นามสกุลในสมัยรัชกาลที่ 6 เปลี่ยนวิธีตั้งชื่อไทยอย่างไร',
        metaDescription: 'อ่านประวัติการตั้งชื่อไทยตามลำดับเวลา ตั้งแต่การเลือกอักษรตามวันเกิดด้วยทักษาปกรณ์ การเริ่มใช้นามสกุลในรัชกาลที่ 6 จนถึงการคำนวณผลรวมชื่อด้วยเลขศาสตร์',
    }],
    // The reviewed case studies generate the excerpt and description from
    // the calculator. Keep those results and the editorial caveats in sync.
    ['supajee-suthampun-numerology-a-plus', {
        title: 'วิเคราะห์ชื่อ ศุภจี สุธรรมพันธุ์ ผลรวมชื่อเดี่ยวกับชื่อเต็มต่างกันอย่างไร',
        metaTitle: 'ศุภจี สุธรรมพันธุ์ วิธีคำนวณผลรวมชื่อและนามสกุล',
    }],
    ['case-study-khemanit-name-analysis', {
        title: 'วิเคราะห์ชื่อ เขมนิจ จามิกรณ์ (แพนเค้ก) จากผังตัวเลขชื่อและนามสกุล',
        metaTitle: 'แพนเค้ก เขมนิจ จามิกรณ์ วิเคราะห์ชื่อจริงและนามสกุลทีละตัวอักษร',
    }],
]);

export function applyArticleSearchPresentation<T extends ArticlePreview>(article: T): T {
    const copy = searchCopy.get(article.slug);
    if (!copy) return article;
    return { ...article, ...copy, metaTitle: copy.metaTitle ?? copy.title };
}
