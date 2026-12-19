export type ArticleTopicCluster = {
    title: string;
    description: string;
    links: ReadonlyArray<{
        href: string;
        label: string;
    }>;
};

export const articleFaqs = [
    {
        question: 'เริ่มตั้งชื่อลูกจากวันเกิดอย่างไรดี?',
        answer: 'เลือกชื่อที่ชอบจากความหมายก่อน ลองเรียกชื่อพร้อมนามสกุล แล้วค่อยตรวจตัวสะกดตามวันเกิดหากครอบครัวใช้หลักทักษา สำหรับวันพุธ ให้เลือกช่วงเวลาเกิดด้วย เพราะผังกลางวันและกลางคืนต่างกัน',
        href: '/articles/auspicious-names-by-birthday-2026',
        label: 'ดูตัวอย่างชื่อลูกตามวันเกิด',
    },
    {
        question: 'คนเกิดวันจันทร์ต้องเลี่ยงอักษรอะไร?',
        answer: 'ตามเกณฑ์ทักษาที่ NameMongkol ใช้ วันจันทร์ตรวจรูปสระ เครื่องหมายบางตัว วรรณยุกต์ และ อ เช่น ชื่อ “กมล” มีเสียงสระเมื่ออ่าน แต่เขียนด้วย ก ม ล จึงผ่านเกณฑ์นี้ ตำราอื่นอาจใช้เกณฑ์ต่างกัน',
        href: '/articles/forbidden-letters-kalakini',
        label: 'เปิดตารางอักษรกาลกิณีครบทุกวัน',
    },
    {
        question: 'ทักษาปกรณ์กับเลขศาสตร์ต่างกันอย่างไร?',
        answer: 'ทักษาปกรณ์จัดอักษรเป็น 8 ภูมิตามวันเกิด ส่วนเลขศาสตร์แทนอักษรด้วยตัวเลขแล้วหาผลรวม จึงเป็นไปได้ที่ชื่อเดียวกันจะผ่านเกณฑ์หนึ่งและไม่ผ่านอีกเกณฑ์หนึ่ง ทั้งสองเป็นความเชื่อส่วนบุคคล',
        href: '/articles/thaksa-pakorn-naming-guide',
        label: 'ลองอ่านผังทักษาจากชื่อจริง',
    },
    {
        question: 'ชื่อมีความหมายดีแต่ผลรวมไม่ตรง ต้องเปลี่ยนไหม?',
        answer: 'ไม่จำเป็น ลองดูว่าชื่อนั้นอ่านง่าย สะกดสะดวก และเจ้าของชื่อชอบหรือไม่ ผลรวมเป็นเพียงเกณฑ์หนึ่งตามความเชื่อและไม่สามารถยืนยันอนาคตของเจ้าของชื่อได้',
        href: '/articles/name-meaning-vs-numerology',
        label: 'เปรียบเทียบความหมายกับผลรวมชื่อ',
    },
    {
        question: 'มีชื่อที่ชอบหลายชื่อ จะเปรียบเทียบอย่างไร?',
        answer: 'ใช้วันเกิดและนามสกุลเดียวกันในทุกตัวเลือก แล้วเทียบคำอ่าน ความหมาย และผลวิเคราะห์ทีละด้าน ลองเขียนและเรียกชื่อเต็มออกเสียงก่อนเลือกชื่อที่จะใช้จริง',
        href: '/compare-names',
        label: 'เปรียบเทียบชื่อที่เลือกไว้',
    },
] as const;

export const topicClusters: ReadonlyArray<ArticleTopicCluster> = [
    {
        title: 'เลือกชื่อลูกตามวันเกิด',
        description: 'ดูคำอ่านและความหมาย แล้วลองตรวจชื่อที่เลือกกับวันเกิดและนามสกุล',
        links: [
            { href: '/articles/monday-girl-names-2569-no-sara', label: '400 ไอเดียชื่อลูกสาววันจันทร์' },
            { href: '/articles/sunday-boy-names-2569-avoid-kalakini', label: '180 ชื่อลูกชายวันอาทิตย์' },
            { href: '/articles/boy-names-wednesday-night-2569', label: 'ชื่อลูกชายวันพุธกลางคืน' },
            { href: '/names/girls/by-birthday', label: 'ชื่อลูกสาวทุกวันเกิด' },
            { href: '/names/boys/by-birthday', label: 'ชื่อลูกชายทุกวันเกิด' },
        ],
    },
    {
        title: 'ตัดสินใจเลือกชื่ออย่างเข้าใจ',
        description: 'แยกความหมายทางภาษาออกจากผลรวม แล้วเลือกชื่อที่เจ้าของชื่อและครอบครัวพอใจ',
        links: [
            { href: '/articles/real-name-nickname-numerology', label: 'ชื่อจริงกับชื่อเล่นต้องมีผลรวมเหมือนกันไหม' },
            { href: '/articles/name-meaning-vs-numerology', label: 'ชื่อความหมายดี แต่ผลรวมไม่ตรง ควรเลือกอย่างไร' },
            { href: '/meaning', label: 'อ่านความหมายชื่อและสถานะคำอ่าน' },
            { href: '/name-check', label: 'ทดลองวิเคราะห์ชื่อร่วมกับนามสกุล' },
        ],
    },
    {
        title: 'เริ่มต้นตั้งชื่อลูก',
        description: 'เหมาะสำหรับพ่อแม่ที่ต้องการชื่อจริง ความหมายดี และไม่ชนอักษรกาลกิณี',
        links: [
            { href: '/search', label: 'ค้นหาชื่อมงคล 5,000+ ชื่อ' },
            { href: '/articles/naming-baby-year-of-horse-2569', label: 'ตั้งชื่อลูกปีมะเมีย 2569' },
            { href: '/articles/naming-tips-2026-year-of-horse', label: 'ชื่อมงคลลูกชายปีมะเมีย' },
            { href: '/articles/100-auspicious-women-names-2026', label: '100 ชื่อมงคลลูกสาว' },
        ],
    },
    {
        title: 'เข้าใจศาสตร์ชื่อมงคล',
        description: 'อ่านพื้นฐานเลขศาสตร์ ทักษา อายตนะ และพลังเงาก่อนเลือกชื่อจริง',
        links: [
            { href: '/articles/thaksa-pakorn-naming-guide', label: 'อ่านผังทักษา 8 ภูมิจากชื่อ' },
            { href: '/articles/4-pillars-of-naming', label: '4 ศาสตร์การตั้งชื่อมงคล' },
            { href: '/articles/numerology-0-9-power-guide', label: 'เลขศาสตร์ 0-9' },
            { href: '/articles/shadow-power-ayatana-6-meaning', label: 'พลังเงาและอายตนะ 6' },
        ],
    },
    {
        title: 'เช็กข้อห้ามก่อนใช้ชื่อ',
        description: 'ดูว่าแต่ละตำราใช้อักษรและตัวเลขในชื่อจริงและชื่อเล่นอย่างไร',
        links: [
            { href: '/articles/forbidden-letters-kalakini', label: 'อักษรกาลกิณีที่ควรเลี่ยง' },
            { href: '/articles/nickname-kalakini-effect', label: 'ชื่อเล่นมีอักษรกาลกิณีได้ไหม' },
            { href: '/articles/micro-analysis-lucky-number-pairs', label: 'คู่เลขมงคลและคู่เลขเสีย' },
        ],
    },
    {
        title: 'ต่อยอดเสริมดวงรายวัน',
        description: 'อ่านที่มาของเลข สี และภาพมงคลที่นิยมใช้ตามวันเกิด',
        links: [
            { href: '/articles/lucky-numbers-2569-guide', label: 'วิธีดูเลขมงคลตามวันเกิด' },
            { href: '/articles/auspicious-colors-2569-guide', label: 'สีมงคลตามวันเกิด 2569' },
            { href: '/articles/caishen-wallpaper-free-download', label: 'วอลเปเปอร์ไฉ่ซิงเอี้ย' },
        ],
    },
    {
        title: 'เลือกเบอร์มือถือ',
        description: 'อ่านคู่ตัวเลขตามความเชื่อและทดลองวิเคราะห์เบอร์ที่ใช้อยู่',
        links: [
            { href: '/articles/auspicious-phone-number-guide-2026', label: 'วิธีอ่านเบอร์ด้วยตัวเอง' },
            { href: '/articles/lucky-phone-numbers-guide-2569', label: 'คู่เลขมงคลและเลขศัตรู' },
            { href: '/articles/most-accurate-phone-number-analysis-2026', label: 'เลือกเบอร์ตามอาชีพ' },
            { href: '/phone-analysis', label: 'วิเคราะห์เบอร์มือถือ' },
        ],
    },
    {
        title: 'ตั้งชื่อสัตว์เลี้ยง',
        description: 'รวมชื่อน่ารัก มงคล และหลายภาษา สำหรับน้องหมา น้องแมว และสัตว์เลี้ยงทุกชนิด',
        links: [
            { href: '/articles/pet-names', label: '500 ชื่อสัตว์เลี้ยงน่ารักและมงคล' },
            { href: '/pet-name', label: 'ระบบค้นหาชื่อสัตว์เลี้ยงมงคล' },
            { href: '/pet-name/dog', label: 'ชื่อสุนัขมงคล' },
            { href: '/pet-name/cat', label: 'ชื่อแมวมงคล' },
        ],
    },
];
