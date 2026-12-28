import React from 'react';
import type { Metadata } from 'next';
import { AdminSidebar } from '@/components/AdminSidebar';

export const metadata: Metadata = {
    robots: {
        index: false,
        follow: false,
        nocache: true,
    },
};

export default function AdminLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <div className="min-h-screen bg-[#0f172a] text-slate-200 font-sans selection:bg-emerald-500/30">
            <AdminSidebar />
            <main className="lg:ml-64 min-h-screen relative transition-all duration-300">
                {process.env.NEXT_PUBLIC_CF_PREVIEW === '1' && (
                    <div role="status" className="border-b border-amber-400/20 bg-amber-400/10 px-4 py-4 pl-16 text-sm text-amber-200 lg:px-8">
                        เว็บทดลอง Cloudflare · ดูข้อมูลจริงได้เท่านั้น การแก้ไขและบันทึกถูกปิดไว้
                    </div>
                )}
                {process.env.NEXT_PUBLIC_CF_STAGING === '1' && process.env.NEXT_PUBLIC_CF_PREVIEW !== '1' && (
                    <div role="status" className="border-b border-amber-400/20 bg-amber-400/10 px-4 py-4 pl-16 text-sm text-amber-200 lg:px-8">
                        เว็บทดลอง Cloudflare ใช้ฐานข้อมูลเดียวกับเว็บหลัก การแก้ไขข้อมูลและเครดิตมีผลจริง
                        เว็บทดลองยังไม่รับชำระเงิน
                    </div>
                )}
                {children}
            </main>
        </div>
    );
}
