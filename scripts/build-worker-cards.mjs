import { createServer } from 'vite';
import { mkdir, readdir, unlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

// Render the same finite set as Next's generateStaticParams, using the local
// project fonts during build. Neither filesystem access nor WASM is needed on
// a request to the Worker. No user-supplied search parameters are rendered.
const vite = await createServer({
  configFile: false,
  envDir: false,
  appType: 'custom',
  resolve: { alias: {
    '@': resolve('src'),
    'server-only': resolve('node_modules/next/dist/compiled/server-only/empty.js'),
  } },
  server: { middlewareMode: true, hmr: false, watch: null },
});
const output = 'public/share-cards';
try {
  const route = await vite.ssrLoadModule('/src/app/api/og/[card]/route.ts');
  const cards = new Set(route.generateStaticParams().map(({ card }) => card));
  if (!cards.has('home.png')) throw Error('Missing home card');
  await mkdir(output, { recursive: true });
  for (const card of cards) {
    if (!/^[a-zA-Z0-9ก-๙._-]+\.png$/.test(card) || card.includes('..')) throw Error('Unexpected card '+card);
    const res = await route.GET(new Request('https://build.invalid/api/og/'+card), { params: Promise.resolve({ card }) });
    const png = Buffer.from(await res.arrayBuffer());
    if (!res.ok || png.length < 24 || png.toString('hex',0,8) !== '89504e470d0a1a0a'
      || png.readUInt32BE(16) !== 1200 || png.readUInt32BE(20) !== 630) throw Error('Invalid image '+card);
    await writeFile(output+'/'+card, png);
  }
  for (const file of await readdir(output)) {
    if (/^[a-zA-Z0-9ก-๙._-]+\.png$/.test(file) && !cards.has(file)) await unlink(output+'/'+file);
  }
  console.log('Generated', cards.size, 'public share cards');
} finally {
  await vite.close();
}
