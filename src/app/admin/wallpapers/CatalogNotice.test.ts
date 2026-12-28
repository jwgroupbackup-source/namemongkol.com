import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { it, expect, vi } from 'vitest';
import { CatalogNotice } from './CatalogNotice';
import { INITIAL_WALLPAPERS } from '@/data/wallpapers';

it.each(['defaults', 'filtered', 'error'] as const)('distinguishes %s without implying a successful database write', mode => {
    const retry = vi.fn();
    const html = renderToStaticMarkup(createElement(CatalogNotice, { mode, retry, reset: vi.fn() }));
    expect(html.includes('ลองโหลดอีกครั้ง')).toBe(mode === 'error');
    expect(html.includes('ล้างคำค้น')).toBe(mode === 'filtered');
    expect(html.includes('href="/wallpapers"')).toBe(mode === 'defaults');
    if (mode === 'defaults') expect(html).toContain(INITIAL_WALLPAPERS.length + ' ภาพ');
    expect(retry).not.toHaveBeenCalled();
});
