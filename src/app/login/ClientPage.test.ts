import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ query: '' }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }), useSearchParams: () => new URLSearchParams(state.query) }));
vi.mock('@/utils/supabase', () => ({ supabase: { auth: {} } }));
vi.mock('@/components/WallpaperAuthContext', () => ({ default: () => createElement('p', null, 'Selected wallpaper') }));
import LoginClientPage from './ClientPage';

it('puts Google and Facebook ahead of the password form for wallpaper downloads', () => {
    const redirect = '/wallpapers/day/monday?id=2&resumeDownload=attempt-123';
    state.query = new URLSearchParams({ redirect }).toString();
    const html = renderToStaticMarkup(createElement(LoginClientPage));
    expect(html).toContain('เข้าสู่ระบบเพื่อดาวน์โหลด');
    expect(html.indexOf('login.social.google')).toBeLessThan(html.indexOf('login.social.facebook'));
    expect(html.indexOf('login.social.facebook')).toBeLessThan(html.indexOf('type="password"'));
    expect(html.match(/ฉันได้อ่านและยอมรับ/g)).toHaveLength(1);
    expect(html).toContain('/register?redirect=');
    expect(html).not.toContain('รับฟรี 30 เครดิต');
});

it('preserves the regular email-first login for other entry points', () => {
    state.query = '';
    const html = renderToStaticMarkup(createElement(LoginClientPage));
    expect(html.indexOf('type="password"')).toBeLessThan(html.indexOf('login.social.facebook'));
    expect(html).toContain('รับฟรี 30 เครดิต');
    expect(html.match(/ฉันได้อ่านและยอมรับ/g)).toHaveLength(1);
});
