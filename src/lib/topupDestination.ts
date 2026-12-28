// The preview shares balances with the main site. Checkout stays on the main site.
export const topupHref = process.env.NEXT_PUBLIC_CF_PREVIEW === '1' ? 'https://www.namemongkol.com/topup' : '/topup';
export const topupLabel = process.env.NEXT_PUBLIC_CF_PREVIEW === '1' ? 'เติมเครดิตที่เว็บหลัก' : 'เติมเครดิต';
