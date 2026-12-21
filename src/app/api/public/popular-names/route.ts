import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { calculateScore } from '@/utils/numerologyUtils';
import { analyzeNameSuitability } from '@/utils/thaksaUtils';
import { getWithdrawnNames, nameKey } from '@/lib/nameVisibility';

export const revalidate = 3600;

const getSupabase = () => createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://dummy.supabase.co',
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'dummy_anon_key',
);

export async function GET() {
    const supabase = getSupabase();
    
    try {
        const [{ data, error }, hidden] = await Promise.all([
            supabase.from('auspicious_names').select('name').limit(2000),
            getWithdrawnNames(),
        ]);

        if (error) {
            console.error('Error fetching popular names:', error);
            throw error;
        }

        if (data && data.length > 0) {
            // สุ่มชื่อจากผลลัพธ์
            const shuffled = data.filter(item => !hidden.has(nameKey(item.name))).sort(() => 0.5 - Math.random());
            
            const processed = shuffled.map((item) => ({
                name: item.name,
                score: calculateScore(item.name),
                suitable: analyzeNameSuitability(item.name).suitable,
            }));

            // พยายามหาชื่อที่ใช้ได้ 8 วันก่อน
            let filtered = processed.filter(item => item.suitable.length === 8);
            
            // ถ้าได้ไม่ถึง 10 ชื่อ ให้ผ่อนปรนเอาชื่อที่ใช้ได้ 7 วัน หรือ 6 วันมาเติมให้ครบ
            if (filtered.length < 10) {
                filtered = [...filtered, ...processed.filter(item => item.suitable.length === 7)];
            }
            if (filtered.length < 10) {
                filtered = [...filtered, ...processed.filter(item => item.suitable.length === 6)];
            }

            // คัดให้เหลือ 10 ชื่อตามลำดับ
            const top10 = filtered.slice(0, 10).map(({ name, score }) => ({ name, score }));
            
            return NextResponse.json({
                success: true,
                data: top10
            }, {
                headers: {
                    'Cache-Control': 'public, max-age=0, s-maxage=3600, must-revalidate',
                    'Vercel-Cache-Tag': 'public-names',
                },
            });
        }

        return NextResponse.json({ success: true, data: [] }, { headers: { 'Cache-Control': 'no-store' } });

    } catch (err) {
        console.error('Failed to fetch /popular-names:', err);
        return NextResponse.json(
            { success: false, data: [] },
            { status: 500, headers: { 'Cache-Control': 'no-store' } }
        );
    }
}
