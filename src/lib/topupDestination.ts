// Staging shares balances with production. The catalogue can be browsed there
// but checkout, payment callbacks and real payment details stay on the main site.
export const productionTopupUrl = 'https://www.namemongkol.com/topup';
export function checkoutDisabled() {
    return process.env.NEXT_PUBLIC_CF_STAGING === '1' || process.env.NEXT_PUBLIC_CF_PREVIEW === '1';
}
export const topupHref = process.env.NEXT_PUBLIC_CF_PREVIEW === '1' ? productionTopupUrl : '/topup';
export const topupLabel = process.env.NEXT_PUBLIC_CF_PREVIEW === '1' ? 'เติมเครดิตที่เว็บหลัก' : 'เติมเครดิต';
