'use client';

import { useState } from 'react';
import Image from 'next/image';
import { User as UserIcon } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { getFirstThaiConsonant } from '@/utils/thaiNameInitial';

interface MemberAvatarProps {
    user: Pick<User, 'id' | 'user_metadata'> | null;
    size: number;
    className?: string;
}

function getAvatarUrl(metadata?: Record<string, unknown>): string | null {
    for (const value of [metadata?.avatar_url, metadata?.picture]) {
        if (typeof value !== 'string' || !value.trim()) continue;

        try {
            const url = new URL(value.trim());
            if (url.protocol === 'https:' && !url.username && !url.password) {
                return url.href;
            }
        } catch {
            // Try the next provider field when metadata is not a valid URL.
        }
    }

    return null;
}

function AvatarContent({ src, name, size }: { src: string | null; name: string; size: number }) {
    const [failed, setFailed] = useState(false);
    const label = name ? `รูปโปรไฟล์ของ${name}` : 'รูปโปรไฟล์สมาชิก';

    if (src && !failed) {
        return (
            <Image
                src={src}
                alt={label}
                width={size}
                height={size}
                unoptimized
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
                onError={() => setFailed(true)}
            />
        );
    }

    const initial = getFirstThaiConsonant(name).toUpperCase();

    return (
        <span role="img" aria-label={label} className="inline-flex h-full w-full items-center justify-center">
            {initial ? (
                <span aria-hidden="true" style={{ fontSize: size * 0.45, lineHeight: 1 }}>{initial}</span>
            ) : (
                <UserIcon size={size * 0.5} aria-hidden="true" />
            )}
        </span>
    );
}

export function MemberAvatar({ user, size, className = '' }: MemberAvatarProps) {
    const metadata = user?.user_metadata;
    const src = getAvatarUrl(metadata);
    const name = [metadata?.name, metadata?.full_name]
        .find((value): value is string => typeof value === 'string' && value.trim().length > 0)
        ?.trim() ?? '';

    return (
        <span
            className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-amber-500 font-bold text-amber-950 ${className}`}
            style={{ width: size, height: size }}
        >
            <AvatarContent key={`${user?.id ?? 'guest'}:${src ?? ''}`} src={src} name={name} size={size} />
        </span>
    );
}
