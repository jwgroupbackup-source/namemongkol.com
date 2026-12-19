import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { ShopNotice } from '@/components/shop/ProductLink';
import { ShopRecommendations } from '@/components/shop/ShopRecommendations';
import { shopProducts } from '@/data/shopProducts';
import { thaksaConfig } from '@/data/thaksa';
import { getShopRecommendations, type RecommendationContext, type RecommendationPlacement } from './shopRecommendations';

beforeAll(() => vi.stubGlobal('React', React));
afterAll(() => vi.unstubAllGlobals());

const namePlacements: RecommendationPlacement[] = [
    'search', 'premium_search', 'name_check', 'home_result', 'generator',
    'name_analysis', 'premium_analysis', 'comparison', 'birthday', 'name_article',
];
const phonePlacements: RecommendationPlacement[] = ['phone_form', 'phone_result', 'phone_article'];

function renderRecommendations(context: RecommendationContext) {
    return renderToStaticMarkup(React.createElement(ShopRecommendations, context));
}

it('matches Monday and the selected gender across search filters and birthday routes', () => {
    const monday = (gender: string) => getShopRecommendations({ placement: 'search', day: 'monday', gender });
    const female = monday('female');
    const male = monday('male');
    expect(female.title).toContain(thaksaConfig.monday.name);
    expect(female.products.map(p => p.id)).toEqual(['28324900526', '23731816461']);
    expect(female.hint).toContain('กระเป๋าสีเหลือง');
    expect(male.products.map(p => p.category)).toEqual(['birthday', 'engraving']);
    expect(monday('neutral').products).not.toEqual(male.products);
    expect(getShopRecommendations({ placement: 'birthday', day: 'monday', gender: 'girls' })).toEqual(female);
    expect(getShopRecommendations({ placement: 'birthday', day: 'monday', gender: 'boys' })).toEqual(male);
});

it('matches each birthday cover and avoids presenting the same bracelet twice', () => {
    for (const day of [...Object.keys(thaksaConfig), undefined]) {
        const { products } = getShopRecommendations({ placement: 'search', day, gender: 'female' });
        expect(products).toHaveLength(2);
        expect(products.some(p => p.id === '20475868239')).toBe(day === 'sunday');
        if (day && day !== 'sunday') expect(products[1].category).toBe('wallets');
        expect(products.filter(p => p.detail === 'Cherie Lucky V2')).toHaveLength(1);
    }
});

it('labels the astrological day separately from a calendar birthday in premium results', () => {
    const { title } = getShopRecommendations({ placement: 'premium_analysis', day: 'wednesday_night' });
    expect(title).toContain('วันทักษา');
    expect(title).toContain('วันพุธกลางคืน');
});

it('reserves the night-specific bracelet for Wednesday night, including for neutral searches', () => {
    for (const day of Object.keys(thaksaConfig)) {
        for (const gender of ['male', 'female', 'neutral', undefined]) {
            const { products } = getShopRecommendations({ placement: 'name_check', day, gender });
            expect(products.some(p => p.id === '28724911594')).toBe(day === 'wednesday_night');
        }
    }
});

it('ignores unknown filters, including object prototype keys, without echoing input', () => {
    const fallback = getShopRecommendations({ placement: 'search' });
    for (const day of ['unknown-day-184', 'constructor', '__proto__']) {
        const context = { placement: 'search', day, gender: 'unknown-gender-861' } as const;
        expect(getShopRecommendations(context)).toEqual(fallback);
        const html = renderRecommendations(context);
        expect(html).not.toContain(day);
        expect(html).not.toContain(context.gender);
    }
});

it.each(phonePlacements)('offers only SIMs at %s even when birthday filters are present', placement => {
    const { products } = getShopRecommendations({ placement, day: 'wednesday_night', gender: 'female' });
    expect(products).toHaveLength(2);
    expect(products.every(p => p.category === 'sim')).toBe(true);
});

it.each([...namePlacements, ...phonePlacements])('renders a disclosed pair of tracked, unmodified catalog links at %s', placement => {
    const context = { placement, day: 'monday', gender: 'female' };
    const { products } = getShopRecommendations(context);
    expect(products).toHaveLength(2);
    expect(new Set(products.map(p => p.id)).size).toBe(2);
    const html = renderRecommendations(context);
    const cards = html.match(/<a\b[^>]*data-placement="[^"]+"[^>]*>/g) ?? [];
    expect(cards).toHaveLength(2);
    products.forEach(({ id }, index) => {
        const original = shopProducts.find(p => p.id === id);
        expect(original).toBeDefined();
        expect(cards[index]).toContain(`href="${original?.affiliate}"`);
        expect(cards[index]).toContain(`data-placement="${placement}"`);
        expect(cards[index]).toContain(`data-track="funnel.shop.${placement}.${id}.outbound"`);
        expect(cards[index]).toContain('rel="sponsored nofollow noopener noreferrer"');
    });
    expect(html).toContain('href="/shop"');
    expect(html).toContain(`data-track="funnel.shop.${placement}.open"`);
    expect(html).toContain(renderToStaticMarkup(React.createElement(ShopNotice)));
});
