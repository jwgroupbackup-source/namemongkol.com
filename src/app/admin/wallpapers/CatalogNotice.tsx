import React from 'react';
import Link from 'next/link';
import { Images } from 'lucide-react';
import { INITIAL_WALLPAPERS } from '@/data/wallpapers';

type Props = { mode: 'defaults' | 'filtered' | 'error'; retry: () => void; reset: () => void };

export function CatalogNotice({ mode, retry, reset }: Props) {
    const action = 'inline-flex min-h-11 items-center font-medium text-emerald-300 underline underline-offset-4 hover:text-emerald-200';
    return (
        <section role={mode === 'error' ? 'alert' : 'status'} className="rounded-xl border border-slate-700 bg-slate-900/50 p-6 sm:p-8">
            <Images aria-hidden="true" className="mb-3 text-slate-400" />
            {mode === 'defaults' ? <>
                <h2 className="text-lg font-semibold text-white">ยังไม่มีวอลเปเปอร์ในฐานข้อมูล</h2>
                <p className="mt-2 max-w-2xl leading-7 text-slate-300">
                    หน้าเว็บใช้ชุดประจำวัน {INITIAL_WALLPAPERS.length} ภาพที่มากับเว็บไซต์
                    เมื่อเพิ่มรายการแรก ระบบจะเปลี่ยนไปแสดงชุดจากฐานข้อมูลบนเว็บหลักด้วย
                </p>
                <Link className={action} href="/wallpapers" prefetch={false}>ดูชุดที่แสดงบนเว็บไซต์</Link>
            </> : mode === 'filtered' ? <>
                <h2 className="text-lg font-semibold text-white">ไม่พบวอลเปเปอร์ที่ตรงกับคำค้น</h2>
                <button type="button" className={action} onClick={reset}>ล้างคำค้น</button>
            </> : <>
                <h2 className="text-lg font-semibold text-white">โหลดรายการไม่ได้ กรุณาตรวจสอบสิทธิ์หรือการเชื่อมต่อ</h2>
                <button type="button" className={action} onClick={retry}>ลองโหลดอีกครั้ง</button>
            </>}
        </section>
    );
}
