import { meaningDiscoverySeeds } from '@/data/meaningDiscovery';

// Only the allowlisted rewrites in next.config.ts reach this static route.
// Arbitrary lookups use the original dynamic page and never allocate ISR pages.
export { default, generateMetadata } from '../../[name]/page';
export const revalidate = 3600;
export const dynamicParams = false;

export function generateStaticParams() {
    return meaningDiscoverySeeds.map(name => ({ name }));
}
