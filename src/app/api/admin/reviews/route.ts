import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { requireAdminRead } from '@/lib/adminRead';
import { adminServiceKey } from '@/lib/adminServiceKey';

const headers = { 'Cache-Control': 'private, no-store' };
function failure(status: number, error: string) {
    return NextResponse.json({ success: false, error }, { status, headers });
}

async function reviewAccess() {
    // The same cookie and user_profiles role checks apply to reads and writes.
    const { supabase, denied } = await requireAdminRead();
    if (denied) return { denied };
    if (process.env.NEXT_PUBLIC_CF_STAGING === '1') return { client: supabase };

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = await adminServiceKey();
    if (!url || !key) return { denied: failure(503, 'ระบบรีวิวยังไม่พร้อม') };
    return { client: createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) };
}

function deniedWrite(req: Request) {
    const origin = req.headers.get('origin');
    return process.env.NEXT_PUBLIC_CF_PREVIEW === '1' || (origin && origin !== new URL(req.url).origin)
        || req.headers.get('sec-fetch-site') === 'cross-site';
}

export async function GET(req: Request) {
    try {
        const { client, denied } = await reviewAccess();
        if (denied) return denied;
        const { searchParams } = new URL(req.url);
        const page = Number(searchParams.get('page') || '1');
        const limit = Number(searchParams.get('limit') || '20');
        if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
            return failure(400, 'เลขหน้าหรือจำนวนรีวิวไม่ถูกต้อง');
        }
        const search = (searchParams.get('search') || '').trim().slice(0, 100);
        const status = searchParams.get('status') || 'all';
        const offset = (page - 1) * limit;
        let query = client.from('reviews')
            .select('*', { count: 'exact' })
            .order('created_at', { ascending: false })
            .range(offset, offset + limit - 1);
        if (status !== 'all') query = query.eq('status', status);
        if (search) {
            const pattern = search.replace(/[\\"]/g, '\\$&');
            query = query.or(`nickname.ilike."%${pattern}%",content.ilike."%${pattern}%"`);
        }
        const { data, error, count } = await query;
        if (error) return failure(error.code === '42501' ? 403 : 503, 'โหลดรีวิวไม่ได้ กรุณาตรวจสอบสิทธิ์แล้วลองใหม่');
        return NextResponse.json({
            success: true,
            reviews: data,
            total: count,
            page,
            totalPages: Math.ceil((count || 0) / limit),
        }, { headers });
    } catch {
        return failure(503, 'โหลดรีวิวไม่ได้ กรุณาลองอีกครั้ง');
    }
}

export async function PUT(req: Request) {
    if (deniedWrite(req)) return failure(403, 'ไม่อนุญาตให้แก้ไขรีวิว');
    try {
        const { client, denied } = await reviewAccess();
        if (denied) return denied;
        const { id, status } = await req.json().catch(() => null) ?? {};
        if (typeof id !== 'string' || !id || !['approved', 'rejected'].includes(status)) {
            return failure(400, 'ข้อมูลรีวิวไม่ถูกต้อง');
        }

        if (status === 'approved') {
            // The reward RPC must not be used to approve records hidden by RLS.
            if (process.env.NEXT_PUBLIC_CF_STAGING === '1') {
                const visible = await client.from('reviews').select('id').eq('id', id).maybeSingle();
                if (visible.error || !visible.data) return failure(403, 'บัญชีนี้ไม่มีสิทธิ์เข้าถึงรีวิวนี้');
            }
            const rpc = await client.rpc('approve_review', { p_review_id: id });
            if (rpc.error?.code === '42501') return failure(403, 'บัญชีนี้ไม่มีสิทธิ์อนุมัติรีวิว');
            if (rpc.error || !rpc.data?.success) return failure(503, 'อนุมัติรีวิวไม่สำเร็จ');
            const { data, error } = await client.from('reviews').select('*').eq('id', id).single();
            if (error) return failure(503, 'โหลดผลการอนุมัติไม่ได้ กรุณาตรวจสอบสถานะก่อนลองอีกครั้ง');
            return NextResponse.json({ success: true, review: data }, { headers });
        }

        // Once rejected, a row may no longer be visible to a session-scoped SELECT.
        const update = client.from('reviews').update({ status, updated_at: new Date().toISOString() }, { count: 'exact' }).eq('id', id);
        if (process.env.NEXT_PUBLIC_CF_STAGING === '1') {
            const { error, count } = await update;
            if (error || count !== 1) return failure(403, 'บัญชีนี้ไม่สามารถแก้ไขรีวิวนี้ได้');
            return NextResponse.json({ success: true, review: { id, status } }, { headers });
        }
        const { data, error } = await update.select().single();
        if (error) return failure(503, 'แก้ไขรีวิวไม่สำเร็จ');
        return NextResponse.json({ success: true, review: data }, { headers });
    } catch {
        return failure(503, 'แก้ไขรีวิวไม่สำเร็จ กรุณาตรวจสอบสถานะก่อนลองอีกครั้ง');
    }
}

export async function DELETE(req: Request) {
    if (deniedWrite(req)) return failure(403, 'ไม่อนุญาตให้ลบรีวิว');
    try {
        const { client, denied } = await reviewAccess();
        if (denied) return denied;
        const id = new URL(req.url).searchParams.get('id');
        if (!id) return failure(400, 'กรุณาระบุรีวิวที่ต้องการลบ');
        const { error, count } = await client.from('reviews').delete({ count: 'exact' }).eq('id', id);
        if (error || count !== 1) return failure(403, 'ไม่พบรีวิวหรือบัญชีนี้ไม่มีสิทธิ์ลบ');
        return NextResponse.json({ success: true, message: 'Deleted successfully' }, { headers });
    } catch {
        return failure(503, 'ลบรีวิวไม่สำเร็จ');
    }
}
