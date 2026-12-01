'use client';

import { useState } from 'react';
import Image from 'next/image';
import type { Review } from '@/types';

type ReviewAvatarProps = {
    review: Pick<Review, 'id' | 'user_id' | 'nickname' | 'avatar'>;
    className?: string;
    sizes?: string;
};

const PALETTES = [
    { background: 'oklch(0.94 0.035 80)', shirt: 'oklch(0.61 0.10 70)' },
    { background: 'oklch(0.94 0.03 165)', shirt: 'oklch(0.52 0.075 175)' },
    { background: 'oklch(0.94 0.03 315)', shirt: 'oklch(0.59 0.09 340)' },
    { background: 'oklch(0.94 0.03 290)', shirt: 'oklch(0.56 0.085 290)' },
    { background: 'oklch(0.94 0.03 235)', shirt: 'oklch(0.54 0.075 240)' },
];
const SKIN_TONES = ['oklch(0.84 0.065 65)', 'oklch(0.76 0.075 58)', 'oklch(0.66 0.075 52)', 'oklch(0.89 0.045 65)'];
const HAIR_TONES = ['oklch(0.28 0.025 55)', 'oklch(0.34 0.045 50)', 'oklch(0.39 0.055 60)', 'oklch(0.37 0.02 265)'];
const INK = 'oklch(0.29 0.025 45)';

function hashSeed(seed: string): number {
    let hash = 2166136261;
    for (const character of seed) hash = Math.imul(hash ^ character.codePointAt(0)!, 16777619);
    return hash >>> 0;
}

function IllustratedAvatar({ seed, nickname }: { seed: string; nickname: string }) {
    const hash = hashSeed(seed);
    const hairstyle = hash % 8;
    const palette = PALETTES[(hash >>> 3) % PALETTES.length];
    const skin = SKIN_TONES[(hash >>> 6) % SKIN_TONES.length];
    const hair = HAIR_TONES[(hash >>> 8) % HAIR_TONES.length];
    const longHair = hairstyle === 1 || hairstyle === 3 || hairstyle === 6;
    const glasses = hairstyle === 2 || hairstyle === 5;

    return (
        <svg viewBox="0 0 96 96" className="h-full w-full" role="img" aria-label={`อวาตาร์ภาพวาดของ ${nickname}`} focusable="false">
            <path fill={palette.background} d="M0 0h96v96H0z" />
            <circle cx="48" cy="43" r="34" fill="oklch(0.98 0.01 80)" opacity="0.55" />
            {hairstyle === 3 && <circle cx="60" cy="17" r="13" fill={hair} />}
            {hairstyle === 6 && <circle cx="33" cy="15" r="11" fill={hair} />}
            {longHair && <path d="M23 43c0-22 9-30 25-30s25 10 25 30v35H23Z" fill={hair} />}
            <path d="M10 100v-7c0-16 14-23 38-23s38 7 38 23v7Z" fill={palette.shirt} />
            <path d="m33 72 15 16 15-16-9-3H42Z" fill="oklch(0.97 0.015 80)" />
            <rect x="41" y="59" width="14" height="18" rx="6" fill={skin} />
            <path d="M41 61h14v9c-6 2-11 0-14-4Z" fill={INK} opacity="0.09" />
            <ellipse cx="28" cy="46" rx="4" ry="6" fill={skin} />
            <ellipse cx="68" cy="46" rx="4" ry="6" fill={skin} />
            <rect x="28" y="18" width="40" height="49" rx="20" fill={skin} />
            {hairstyle === 0 && <path d="M26 42V30c0-16 10-20 23-20 14 0 23 9 21 25l-4 7-3-16c-10 5-20 5-31 2l-2 14Z" fill={hair} />}
            {hairstyle === 1 && <path d="M25 47V32c0-13 9-20 23-20s24 9 24 23v12l-7-13c-10-1-15-6-18-11-5 9-10 12-16 13l-2 11Z" fill={hair} />}
            {hairstyle === 2 && <path d="M26 41V28c0-14 10-20 22-20 11 0 21 6 23 19-10 6-26 8-38 4l-3 10Zm38-14 6 4v12h-4Z" fill={hair} />}
            {hairstyle === 3 && <path d="M26 43V30c0-13 9-19 22-19s22 9 22 22v10l-5-13c-8 0-13-5-17-9-4 6-10 9-17 10l-2 12Z" fill={hair} />}
            {hairstyle === 4 && <g fill={hair}>
                <circle cx="29" cy="27" r="9" /><circle cx="37" cy="18" r="10" />
                <circle cx="49" cy="15" r="10" /><circle cx="61" cy="19" r="10" />
                <circle cx="68" cy="28" r="9" />
                <path d="M25 26h8v17h-4Zm39 0h8l-3 17h-3Z" />
            </g>}
            {hairstyle === 5 && <path d="M26 42V29c0-14 10-20 22-20 15 0 24 8 23 24l-5 9-3-16c-9 5-17 6-29 4l-4 12Z" fill={hair} />}
            {hairstyle === 6 && <path d="M26 43V31c0-14 10-20 22-20 14 0 23 9 23 22v10l-6-12c-7 1-13-3-17-8-4 5-10 8-17 9l-2 11Z" fill={hair} />}
            {hairstyle === 7 && <path d="M26 43V30c0-15 9-21 22-21s23 8 23 22v12l-6-10-2-9c-9 8-17 10-30 9l-4 10Z" fill={hair} />}
            <g fill="none" stroke={hair} strokeWidth="1.6" strokeLinecap="round">
                <path d="M36 38q4-2 8 0m8 0q4-2 8 0" />
            </g>
            <g fill={INK}><ellipse cx="40" cy="45" rx="1.7" ry="2" /><ellipse cx="56" cy="45" rx="1.7" ry="2" /></g>
            <path d="m48 47-1 6h3" fill="none" stroke={INK} strokeOpacity="0.28" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M42 58q6 5 12 0" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />
            <g fill="oklch(0.65 0.12 30)" opacity="0.18"><ellipse cx="35" cy="53" rx="4" ry="2.5" /><ellipse cx="61" cy="53" rx="4" ry="2.5" /></g>
            {glasses && <g fill="none" stroke={hair} strokeWidth="1.8">
                <rect x="32" y="40" width="14" height="11" rx="4" /><rect x="50" y="40" width="14" height="11" rx="4" />
                <path d="M46 44h4m-22-2 4 2m32 0 4-2" />
            </g>}
            {(hairstyle === 1 || hairstyle === 6) && <g fill="oklch(0.78 0.1 80)"><circle cx="27" cy="52" r="2" /><circle cx="69" cy="52" r="2" /></g>}
        </svg>
    );
}

function ReviewAvatarContent({ src, seed, nickname, sizes }: { src: string | null; seed: string; nickname: string; sizes: string }) {
    const [failed, setFailed] = useState(false);
    if (!src || failed) return <IllustratedAvatar seed={seed} nickname={nickname} />;

    return <Image src={src} alt={`รูปโปรไฟล์ของ ${nickname}`} fill sizes={sizes} className="object-cover" unoptimized referrerPolicy="no-referrer" onError={() => setFailed(true)} />;
}

export function ReviewAvatar({ review, className = '', sizes = '56px' }: ReviewAvatarProps) {
    const seed = review.user_id || review.id || review.nickname;
    const value = typeof review.avatar === 'string' ? review.avatar.trim() : '';
    let src: string | null = null;
    if (value.startsWith('/') && !value.startsWith('//')) src = value;
    else if (value) {
        try {
            const url = new URL(value);
            if (url.protocol === 'https:' && !url.username && !url.password) src = url.href;
        } catch { /* Invalid images use the same illustration as missing images. */ }
    }

    return (
        <span className={`relative inline-flex shrink-0 overflow-hidden rounded-full ${className}`}>
            <ReviewAvatarContent key={`${seed}:${src ?? ''}`} src={src} seed={seed} nickname={review.nickname} sizes={sizes} />
        </span>
    );
}
