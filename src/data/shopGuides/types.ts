import type { ShopGuideSlug } from '../shopGuideLinks';

export type ShopGuide = {
    slug: ShopGuideSlug;
    title: string;
    description: string;
    intro: string;
    comparisons: { id: string; bestFor: string; check: string }[];
    sections: { heading: string; body: string; rows?: [string, string][] }[];
    questions: { question: string; answer: string }[];
    tool: { href: string; label: string };
};
