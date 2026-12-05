import Link from 'next/link';
import { NamingIntentLinks } from '@/components/names/NamingIntentLinks';
import { premiumSearchFaqItems } from '@/data/premiumSearchSeo';
import { calculateScore } from '@/utils/calculateScore';

const linkClass = 'inline-flex min-h-11 items-center font-semibold text-amber-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-700';

export function PremiumSearchGuide() {
    const exampleName = 'กานต์';
    const exampleSurname = 'ใจดี';
    const nameScore = calculateScore(exampleName);
    const surnameScore = calculateScore(exampleSurname);

    return (
        <section id="premium-name-guide" aria-labelledby="premium-name-guide-title" className="mx-auto max-w-5xl space-y-12 py-8 text-[#1a1a3e] sm:py-12">
            <div>
                <h2 id="premium-name-guide-title" className="text-2xl font-bold leading-relaxed sm:text-3xl">เลือกชื่อมงคลก่อนเปลี่ยนจริง ทีละขั้น</h2>
                <p className="mt-4 max-w-[70ch] leading-8 text-[#5a5a82]">
                    ชื่อใหม่ควรเป็นชื่อที่คุณชอบและใช้สะดวก เลขศาสตร์และทักษาเป็นข้อมูลตามความเชื่อที่เลือกใช้ประกอบได้
                    โดยไม่มีคะแนนใดรับประกันอนาคต ค่อย ๆ คัดตัวเลือกตามลำดับนี้
                </p>
                <ol className="mt-6 list-decimal space-y-5 pl-6 marker:font-bold marker:text-amber-800">
                    <li className="pl-2">
                        <h3 className="font-bold leading-7">เลือกความหมายและเสียงอ่าน</h3>
                        <p className="mt-1 max-w-[70ch] leading-8 text-[#5a5a82]">อ่านชื่อคู่กับนามสกุลทั้งช้าและเร็ว ลองให้คนใกล้ตัวอ่านจากตัวสะกด และเก็บชื่อที่ชอบไว้หลายตัวเลือก</p>
                    </li>
                    <li className="pl-2">
                        <h3 className="font-bold leading-7">ตรวจวันเกิดและอักษรตามหลักทักษา</h3>
                        <p className="mt-1 max-w-[70ch] leading-8 text-[#5a5a82]">เลือกวันเกิดจริงเพื่อคัดอักษรกาลกิณี จากนั้นเลือกอักษรนำเดช ศรี หรืออักษรที่ระบบเปิดให้เลือกตามเงื่อนไข ไม่ใช้คะแนนแทนความพอใจของเจ้าของชื่อ</p>
                    </li>
                    <li className="pl-2">
                        <h3 className="font-bold leading-7">คัดผลรวมชื่อ แล้วอ่านรายละเอียด</h3>
                        <p className="mt-1 max-w-[70ch] leading-8 text-[#5a5a82]">เลือกผลรวมเลขศาสตร์ที่ต้องการ แล้วตรวจคำอ่านและความหมายเมื่อมีข้อมูล ผลรวมในตัวกรองนี้เป็นของชื่อจริง ส่วนผลของชื่อเต็มต้องตรวจร่วมกับนามสกุลอีกครั้ง</p>
                    </li>
                    <li className="pl-2">
                        <h3 className="font-bold leading-7">วิเคราะห์ชื่อเต็มก่อนตัดสินใจ</h3>
                        <p className="mt-1 max-w-[70ch] leading-8 text-[#5a5a82]">นำตัวเลือกไปดูผลรวม คู่เลข และทักษาร่วมกับนามสกุลในเครื่องมือฟรี ใช้ข้อมูลวันเกิดเดียวกันเมื่อต้องการเปรียบเทียบหลายชื่อ</p>
                        <Link prefetch={false} href="/name-check" className={linkClass}>วิเคราะห์ชื่อและนามสกุลฟรี →</Link>
                    </li>
                </ol>
            </div>

            <section aria-labelledby="premium-surname-example-title" className="border-y border-[#ddddf0] py-7">
                <h2 id="premium-surname-example-title" className="text-xl font-bold leading-relaxed sm:text-2xl">ตัวอย่าง: ทำไมต้องตรวจชื่อร่วมกับนามสกุล</h2>
                <p className="mt-3 max-w-[70ch] leading-8 text-[#5a5a82]">
                    ใช้ข้อมูลสมมติ “{exampleName} {exampleSurname}” เพื่ออธิบายการคำนวณเท่านั้น ตามตารางค่าอักษรของระบบ
                    ชื่อ “{exampleName}” ได้ {nameScore} และนามสกุล “{exampleSurname}” ได้ {surnameScore}
                    {' '}ผลรวมชื่อเต็มจึงเป็น {nameScore} + {surnameScore} = {nameScore + surnameScore}
                </p>
                <p className="mt-3 max-w-[70ch] leading-8 text-[#5a5a82]">
                    ตัวอย่างนี้ไม่ได้เป็นการแนะนำชื่อหรือยืนยันว่าผ่านเกณฑ์ Pro เมื่อเปลี่ยนชื่อจริง ผลรวมชื่อเต็มและคู่เลขที่อ่านร่วมกันก็อาจเปลี่ยนไป
                    จึงควรตรวจชื่อเต็มทุกตัวเลือก อ่าน{' '}
                    <Link prefetch={false} href="/methodology" className={linkClass}>วิธีคำนวณของ NameMongkol</Link>
                    {' '}หากต้องการตรวจที่มาของค่าอักษรและเกณฑ์แปลผล
                </p>
            </section>

            <NamingIntentLinks context="premium" />

            <section aria-labelledby="premium-search-faq-title">
                <h2 id="premium-search-faq-title" className="text-2xl font-bold leading-relaxed">คำถามก่อนเปลี่ยนชื่อมงคลด้วย Pro</h2>
                <div className="mt-5 divide-y divide-[#ddddf0] border-y border-[#ddddf0]">
                    {premiumSearchFaqItems.map(faq => (
                        <details key={faq.question} className="py-2">
                            <summary className="min-h-11 cursor-pointer py-2 font-semibold leading-7 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-700">{faq.question}</summary>
                            <p className="max-w-[70ch] pb-4 pt-2 leading-8 text-[#5a5a82]">{faq.answer}</p>
                        </details>
                    ))}
                </div>
                <p className="mt-5 text-sm leading-7 text-[#5a5a82]">
                    จัดทำโดย <Link prefetch={false} href="/about" className={linkClass}>ทีมงาน NameMongkol</Link>
                    {' '}· <Link prefetch={false} href="/methodology#premium-curation" className={linkClass}>หลักเกณฑ์คัดรายชื่อพรีเมียม</Link>
                </p>
            </section>
        </section>
    );
}
