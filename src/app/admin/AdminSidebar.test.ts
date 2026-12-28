import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { AdminSidebar } from '@/components/AdminSidebar';

vi.mock('next/navigation', () => ({ usePathname: () => '/admin', useRouter: () => ({}) }));
vi.mock('@/utils/supabase', () => ({ supabase: {} }));

function sidebar(worker: boolean, staging: boolean, preview: boolean) {
    vi.stubEnv('NEXT_PUBLIC_CF_WORKER', worker ? '1' : '0');
    vi.stubEnv('NEXT_PUBLIC_CF_STAGING', staging ? '1' : '0');
    vi.stubEnv('NEXT_PUBLIC_CF_PREVIEW', preview ? '1' : '0');
    return renderToStaticMarkup(createElement(AdminSidebar));
}

afterEach(() => vi.unstubAllEnvs());

it('renders the full staging menu with four service-only reports visibly disabled', () => {
    const html = sidebar(true, true, false);
    expect(html.match(/href="\/admin/g)).toHaveLength(13);
    expect(html.match(/aria-disabled="true"/g)).toHaveLength(4);
    for (const name of ['รายชื่อที่เคยวิเคราะห์', 'สมาชิกที่กลับมาใช้งาน', 'ผู้เข้าชมรายวัน', 'Google Search Console']) {
        expect(html).toContain(name);
    }
    for (const path of ['reviews', 'slips', 'settings', 'premium-names', 'users']) {
        expect(html).toContain(`href="/admin/${path}"`);
    }
    expect(html).not.toMatch(/href="\/admin\/(?:analysis-results|returning-members|page-traffic|search-console)"/);
});

it('keeps the original Vercel and legacy preview menus separate from the full Worker', () => {
    expect(sidebar(false, false, false).match(/href="\/admin/g)).toHaveLength(16);
    expect(sidebar(true, false, true).match(/href="\/admin/g)).toHaveLength(11);
    expect(sidebar(true, false, false).match(/href="\/admin/g)).toHaveLength(17);
});
