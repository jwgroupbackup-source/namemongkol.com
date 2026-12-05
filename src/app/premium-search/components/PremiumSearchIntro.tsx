import Link from 'next/link';

export function PremiumSearchIntro() {
    return (
        <div className="max-w-3xl space-y-2 text-sm leading-7 text-[#5a5a82]">
            <p>
                คัดชื่อจริงสำหรับเปลี่ยนชื่อมงคลจากฐานพรีเมียม โดยเลือกวันเกิด อักษรนำ และผลรวมเลขศาสตร์
                แล้วนำชื่อที่สนใจไปตรวจร่วมกับนามสกุลก่อนตัดสินใจ
            </p>
            <p>
                ปรับตัวกรองและดูตัวอย่างได้ฟรี ใช้ 15 เครดิตเมื่อยืนยันปลดล็อกได้สูงสุด 20 ชื่อต่อหมวดอักษร
                {' '}หากยังไม่มีแนวชื่อที่ชอบ เริ่มจาก{' '}
                <Link prefetch={false} href="/search" className="inline-flex min-h-11 items-center font-semibold text-amber-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-700">ค้นหาชื่อมงคลฟรี</Link>
            </p>
        </div>
    );
}
