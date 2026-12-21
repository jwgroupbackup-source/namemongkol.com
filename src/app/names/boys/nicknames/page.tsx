import { NamesCategoryPage, categoryMetadata } from '@/components/names/NamesCategoryPage';
export const revalidate = 3600;
export const metadata = categoryMetadata('boys', 'nicknames');
export default function Page() { return <NamesCategoryPage gender="boys" mode="nicknames"/>; }
