'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { BookOpen } from 'lucide-react';
import { getArticleThumbnail } from '@/lib/articleThumbnails';

interface ArticleImageProps {
    src?: string;
    alt: string;
    priority?: boolean;
    className?: string;
    objectFit?: 'cover' | 'contain';
    objectPosition?: string;
    sizes?: string;
    variant?: 'card' | 'related' | 'detail' | 'wide';
}

export const ArticleImage: React.FC<ArticleImageProps> = ({ 
    src, 
    alt, 
    priority = false, 
    className,
    objectFit = 'cover',
    objectPosition = 'center',
    sizes,
    variant = 'card',
}) => {
    const [failedSrc, setFailedSrc] = useState<string | null>(null);
    const [failedVariant, setFailedVariant] = useState<string | null>(null);
    const hasError = Boolean(src && failedSrc === src);

    if (!src || hasError) {
        return (
            <div 
                className={`w-full h-full flex items-center justify-center bg-slate-800 text-slate-600 relative overflow-hidden transition-transform duration-500 ${className || 'group-hover:scale-105'}`}
                role="img"
                aria-label={alt || 'ไม่พบรูปภาพ'}
            >
                <BookOpen size={32} className="opacity-50" aria-hidden="true" />
                <div className="absolute inset-0 bg-gradient-to-br from-white/5 to-transparent"></div>
            </div>
        );
    }

    // Retry the public original once if the generated thumbnail or Next optimizer fails.
    const useOriginal = src.startsWith('http') || failedVariant === src;

    const objectFitClass = objectFit === 'contain' ? 'object-contain' : 'object-cover';
    const resolvedSizes = sizes ?? {
        card: '(max-width: 640px) 92vw, (max-width: 1024px) 45vw, 25vw',
        related: '(max-width: 768px) 92vw, 30vw',
        detail: '(max-width: 768px) 92vw, 768px',
        wide: '(max-width: 768px) 96vw, (max-width: 1200px) 92vw, 1040px',
    }[variant];
    const imageClass = `${objectFitClass} transition-transform duration-500 ${className || 'group-hover:scale-105'}`;
    const thumbnail = (variant === 'card' || variant === 'related') && !useOriginal
        ? getArticleThumbnail(src) : null;

    if (thumbnail) {
        // The build already resized and encoded these two responsive sources.
        return (
            // eslint-disable-next-line @next/next/no-img-element
            <img
                {...thumbnail}
                alt={alt}
                sizes={resolvedSizes}
                fetchPriority={priority ? 'high' : 'auto'}
                loading={priority ? 'eager' : 'lazy'}
                decoding="async"
                className={`absolute inset-0 h-full w-full ${imageClass}`}
                style={{ objectPosition }}
                onError={() => setFailedVariant(src)}
            />
        );
    }

    return (
        <Image
            key={useOriginal ? 'original' : 'optimized'}
            src={src}
            alt={alt}
            fill
            priority={priority}
            loading={priority ? 'eager' : 'lazy'}
            className={imageClass}
            style={{ objectPosition }}
            sizes={resolvedSizes}
            onError={() => useOriginal ? setFailedSrc(src) : setFailedVariant(src)}
            unoptimized={useOriginal}
            quality={75}
        />
    );
};
