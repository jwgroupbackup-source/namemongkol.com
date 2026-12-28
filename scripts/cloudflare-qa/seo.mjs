import assert from 'node:assert/strict';

const main = 'https://www.namemongkol.com';
const preview = 'https://namemongkol-preview.nattee-pao.workers.dev';
async function read(base, path) {
  const res = await fetch(base+path,{ redirect:'error', signal:AbortSignal.timeout(40000) });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-robots-tag')?.includes('noindex') ?? false, base===preview);
  assert.ok(!res.headers.has('set-cookie'));
  return res.text();
}
for (const base of [main,preview]) {
  const rules = (await read(base,'/robots.txt')).split(/User-agent:\s*\*/i)[1].split(/User-agent:/i)[0];
  assert.equal(/^Disallow:[ \t]*\/[ \t]*\r?$/mi.test(rules),base===preview);
  if (base===main) {
    assert.match(rules,/^Allow:[ \t]*\/[ \t]*\r?$/mi);
    assert.match(rules,/Disallow: \/admin/);
  }
  for (const path of ['/','/shop','/articles']) {
    const html = await read(base,path);
    const href = html.match(/<link[^>]*rel="canonical"[^>]*href="([^"]+)"/)?.[1];
    assert.equal(new URL(href).href, new URL(path,base).href);
    if (base===main) assert.doesNotMatch(html, /<meta[^>]+name="robots"[^>]+noindex/i);
  }
  console.log('OK robots / canonical',base===main?'main':'preview');
}
for(const path of ['/sitemap.xml','/image-sitemap.xml']) {
  const locations = async base => {
    const xml = await read(base,path);
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([,value])=>{
      const url=new URL(value);
      assert.equal(url.origin,base);
      return url.pathname+url.search;
    });
    assert.ok(locs.length>0);
    return locs.sort();
  };
  const a = await locations(main), b = await locations(preview);
  const same = JSON.stringify(a)===JSON.stringify(b);
  console.log(path,{main:a.length, preview:b.length, same});
  if(!same)process.exitCode=1;
}
const apex = await fetch('https://namemongkol.com/', {redirect:'manual', signal:AbortSignal.timeout(30000)});
assert.ok([301,308].includes(apex.status));
assert.equal(new URL(apex.headers.get('location')).href,main+'/');
console.log('OK apex redirect',apex.status);
