// Run after "npm run build". Inspect the actual ISR output, including the HTML
// crawlers see without JavaScript. No requests to production or affiliate sites.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const { routes } = JSON.parse(readFileSync('.next/prerender-manifest.json', 'utf8'));
const app = '.next/server/app';
const monday = '/articles/monday-girl-names-2569-no-sara';
const hourly = [
    monday, '/articles/sunday-boy-names-2569-avoid-kalakini', '/articles/100-auspicious-women-names-2026',
    '/search', '/names', '/premium-search', '/api/public/premium-names', '/api/public/popular-names', '/sitemap.xml',
];
for (const path of [...hourly, '/api/live-stats', '/api/public/stats']) {
    const ttl = routes[path]?.initialRevalidateSeconds;
    console.log(path, ttl);
    assert.equal(ttl, hourly.includes(path) ? 3600 : 300, path);
}

const sitemap = readFileSync(app + '/sitemap.xml.body', 'utf8');
const html = path => readFileSync(app + path + '.html', 'utf8').split('<script>self.__next_f.push')[0];
// /meaning reads the visitor's GET query and renders per request. Only the
// bounded, editorial /meaning/featured/* pages belong in the ISR manifest.
const meanings = Object.keys(routes).filter(path => path.startsWith('/meaning/featured/'));
assert.ok(meanings.length);
for (const path of meanings) assert.equal(routes[path].initialRevalidateSeconds, 3600, path);
assert.ok(sitemap.includes('/meaning</loc>'));
for (const path of [monday, '/name-check', '/search', '/names', '/shop']) {
    const page = html(path);
    const canonical = page.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
    assert.ok(canonical && new URL(canonical).pathname === path, 'Canonical ' + path);
    assert.ok(sitemap.includes('<loc>' + canonical + '</loc>'), 'Sitemap ' + path);
    assert.match(page, /<h1\b/, path);
    if (['/names', '/name-check', '/search'].includes(path)) {
        assert.ok(page.includes('/api/og' + path + '.png'), 'Share image ' + path);
    }
}
const count = html(monday).match(/data-name-field="name"/g)?.length;
assert.ok(count > 0, 'Expected visible name rows in the Monday article');
const affiliateLinks = new Set(html('/shop').match(/href="https:\/\/s\.shopee\.co\.th\/[^"]+"/g));
assert.equal(affiliateLinks.size, 20, 'Shop affiliate products');
const cards = readdirSync(app + '/api/og').filter(name => name.endsWith('.png.body'));
for (const name of ['search.png.body', 'name-check.png.body', 'names.png.body']) assert.ok(cards.includes(name), name);
assert.equal(cards.filter(name => name.startsWith('wallpapers-day-')).length, 8);
assert.equal(cards.filter(name => name.startsWith('wallpapers-zodiac-')).length, 12);
for (const name of cards) {
    const image = readFileSync(app + '/api/og/' + name);
    assert.equal(image.toString('hex', 0, 8), '89504e470d0a1a0a', name);
    assert.deepEqual([image.readUInt32BE(16), image.readUInt32BE(20)], [1200, 630], name);
}
const premium = readFileSync(app + '/api/public/premium-names.body');
const catalog = JSON.parse(premium);
assert.ok(catalog.success && catalog.total > 0 && catalog.total === catalog.data.length);
console.log({ nameRows: count, products: affiliateLinks.size, cards: cards.length, meanings: meanings.length,
    premiumNames: catalog.total, premiumBytes: premium.length });
