import { Metadata } from 'next';
import SlipUploader from '@/components/SlipUploader';
import { checkoutDisabled, productionTopupUrl } from '@/lib/topupDestination';
import { pricingTierSchema } from '@/lib/commerce';
import { createClient } from '@/utils/supabaseServer';

export const metadata: Metadata = {
    title: 'ตรวจสอบสลิป | NameMongkol',
    description: 'ระบบตรวจสอบสลิปการโอนเงินอัตโนมัติของ NameMongkol สำหรับการเติมเครดิต',

    robots: {
        index: false, // Internal tool - should not be indexed
        follow: false,
    },
};

export default async function SlipVerificationPage({ searchParams }: { searchParams: Promise<{ tier_id?: string }> }) {
    if (checkoutDisabled()) {
        return <main className="mx-auto max-w-lg px-6 py-32 text-center">
            <h1 className="text-2xl font-bold">ตรวจสอบสลิป</h1>
            <p className="my-4">เว็บทดลองไม่รับสลิป กรุณาเลือกแพ็กเกจและส่งสลิปที่เว็บไซต์หลัก</p>
            <a className="inline-block rounded-xl bg-amber-400 px-5 py-3 font-bold text-slate-950" href={productionTopupUrl}>
                ไปหน้าเติมเครดิต
            </a>
        </main>;
    }
    // A standalone upload also needs a tier ID. Only render the upload form
    // after the member picks a current tier, as in the main checkout modal.
    const { tier_id } = await searchParams;
    const supabase = await createClient();
    const { data } = await supabase.from('pricing_tiers').select('id,name,price,credits').order('price');
    const tiers = (data ?? []).flatMap(tier => {
        const parsed = pricingTierSchema.safeParse(tier);
        return parsed.success ? [parsed.data] : [];
    });
    const selected = tiers.find(tier => tier.id === tier_id);
    return (
        <div className="px-6 py-32">
            <h1 className="text-3xl font-bold mb-8 text-center text-transparent bg-clip-text bg-gradient-to-r from-teal-200 to-emerald-400">
                ระบบตรวจสอบสลิป
            </h1>
            <div className="max-w-xl mx-auto">
                <p className="mb-3 text-center">เลือกแพ็กเกจให้ตรงกับยอดโอนก่อนส่งสลิป</p>
                <div className="mb-6 grid gap-2">
                    {tiers.map(tier => (
                        <a key={tier.id} href={`/slip-verification?tier_id=${tier.id}`} aria-current={selected === tier ? 'true' : undefined}
                            className="rounded-xl border border-slate-300 p-3 text-center aria-current:bg-amber-300 aria-current:text-slate-950">
                            {tier.name} · {tier.credits} เครดิต · {tier.price} บาท
                        </a>
                    ))}
                    {!tiers.length && <p role="alert">โหลดแพ็กเกจไม่ได้ กรุณาลองใหม่อีกครั้ง</p>}
                </div>
                {selected && <SlipUploader key={selected.id} tierId={selected.id} amount={selected.price} credits={selected.credits} />}
            </div>
        </div>
    );
}
