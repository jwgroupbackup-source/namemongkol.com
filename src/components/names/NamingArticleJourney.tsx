import React from 'react';
import Link from 'next/link';
import { getArticleNamingJourney } from '@/lib/articleNamingJourney';
import styles from './namingArticleJourney.module.css';

/** Keep this contextual link available for both CMS and repository article bodies. */
export function ChangeNameProLink({ slug }: { slug: string }) {
    const proStep = getArticleNamingJourney(slug)?.steps.find(step => step.href === '/premium-search');
    if (!proStep) return null;
    return (
        <p className="my-6 text-base leading-8 text-[#5a5a82]">
            หากยังไม่มีชื่อใหม่ในใจ ลอง{' '}
            <Link prefetch={false} href={proStep.href} className="font-semibold text-amber-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-700">{proStep.label}</Link>
            {' '}ตามวันเกิด อักษรนำ และผลรวมชื่อ แล้วนำตัวเลือกไปตรวจร่วมกับนามสกุล ดูเงื่อนไขเครดิตก่อนปลดล็อกรายชื่อเพิ่มเติม
        </p>
    );
}

export function NamingArticleJourney({ slug }: { slug: string }) {
    const journey = getArticleNamingJourney(slug);
    if (!journey) return null;
    return (
        <nav className={styles.journey} aria-labelledby="article-naming-journey-title">
            <h2 id="article-naming-journey-title">{journey.title}</h2>
            <p className={styles.intro}>{journey.description}</p>
            <ol className={styles.steps}>
                {journey.steps.map((step, index) => (
                    <li key={step.href}>
                        <span className={styles.number} aria-hidden="true">{index + 1}.</span>
                        <div>
                            <Link prefetch={false} href={step.href}>{step.label}</Link>
                            <p>{step.description}</p>
                        </div>
                    </li>
                ))}
            </ol>
            {journey.related.length > 0 && <div className={styles.related}>
                <span>อ่านประกอบ:</span>
                {journey.related.map(link => <Link key={link.href} prefetch={false} href={link.href}>{link.label}</Link>)}
            </div>}
        </nav>
    );
}
