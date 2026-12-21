import { timingSafeEqual } from 'node:crypto';
import { revalidateTag } from 'next/cache';
import { expireNameVisibility } from '@/lib/publicNameInvalidation';
import { ARTICLE_NAME_TABLE_TAG } from '@/lib/articleNameTableCache';
import { NextResponse } from 'next/server';

function matchesSecret(value: string | null, expected: string | undefined) {
    if (!value || !expected) return false;
    const received = Buffer.from(value);
    const configured = Buffer.from(expected);
    return received.length === configured.length && timingSafeEqual(received, configured);
}

export async function POST(request: Request) {
    if (!matchesSecret(request.headers.get('x-revalidate-secret'), process.env.REVALIDATE_SECRET)) {
        return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    // An external import may have withdrawn multiple names without sending IDs.
    expireNameVisibility();
    revalidateTag(ARTICLE_NAME_TABLE_TAG, { expire: 0 });

    return NextResponse.json({ success: true });
}
