'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { trackEvent } from '@/lib/analytics';
import { intentMetadata, readWallpaperIntent, WALLPAPER_RESUME_PARAM } from '@/lib/wallpaperDownloadIntent';

export default function WallpaperAuthContext({ redirect, page }: { redirect: string; page: 'login' | 'register' }) {
    const [name, setName] = useState('ภาพวอลเปเปอร์ที่คุณเลือก');
    const [premium, setPremium] = useState<boolean | null>(null);
    const url = new URL(redirect, 'https://namemongkol.invalid');
    url.searchParams.delete(WALLPAPER_RESUME_PARAM);
    const back = `${url.pathname}${url.search}`;
    useEffect(() => {
        let active = true;
        const intent = readWallpaperIntent();
        if (intent?.returnPath === redirect) {
            if (intent.wallpaperName) setName(intent.wallpaperName);
            void trackEvent(`wallpapers.download.${page === 'login' ? 'login_view' : 'register_view'}`, { metadata: intentMetadata(intent) });
            setPremium(intent.premium);
        }
        const params = new URL(redirect, 'https://namemongkol.invalid').searchParams;
        void (async () => {
            if (params.get('id')) {
                const { INITIAL_WALLPAPERS, ZODIAC_WALLPAPERS } = await import('@/data/wallpapers');
                const wallpaper = [...INITIAL_WALLPAPERS, ...ZODIAC_WALLPAPERS].find(item => item.id === Number(params.get('id')));
                if (active && wallpaper) { setName(wallpaper.name); setPremium(wallpaper.premium); }
            } else if (params.get('image')) {
                const { PAID_WALLPAPERS } = await import('@/data/paidWallpapers');
                const product = PAID_WALLPAPERS.find(item => item.id === params.get('image'));
                if (active && product) { setName(product.name); setPremium(true); }
            }
        })().catch(() => { /* Context must never prevent signing in. */ });
        return () => { active = false; };
    }, [redirect, page]);
    return <div className="mt-4 space-y-2 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-left text-sm text-slate-200">
        <p className="font-semibold">{name}</p>
        <p className="leading-relaxed text-slate-300">{premium === false ? 'เข้าสู่ระบบหรือสมัครสมาชิกฟรี แล้วระบบจะดาวน์โหลดภาพนี้ต่อให้คุณ' : 'เข้าสู่ระบบเพื่อกลับไปยังภาพเดิม ภาพที่ใช้เครดิตจะให้ยืนยันก่อนทุกครั้ง'}</p>
        <Link prefetch={false} href={back} className="inline-flex min-h-11 items-center text-amber-300 underline underline-offset-4">กลับไปดูภาพ</Link>
    </div>;
}
