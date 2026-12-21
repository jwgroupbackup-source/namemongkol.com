import { NamesCategoryPage, categoryMetadata } from '@/components/names/NamesCategoryPage';
export const revalidate = 3600;
export const metadata = categoryMetadata('girls', 'nicknames');
export default function Page() { return <NamesCategoryPage gender="girls" mode="nicknames"/>; }
