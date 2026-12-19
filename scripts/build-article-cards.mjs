import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

// Only local public covers. Private originals and remote images never enter this
// build step. The manifest contains only successfully generated variants.
const source = 'public/images/articles';
const output = 'public/article-cards';
const manifest = {};
await mkdir(output, { recursive: true });
await mkdir('.local', { recursive: true });

for (const entry of await readdir(source, { withFileTypes: true })) {
    if (!entry.isFile() || !/\.(webp|png|jpe?g)$/i.test(entry.name)) continue;
    try {
        const input = await readFile(path.join(source, entry.name));
        const images = [];
        for (const width of [480, 800]) {
            const { data, info } = await sharp(input)
                .rotate()
                .resize({ width, withoutEnlargement: true })
                .webp({ quality: 75 })
                .toBuffer({ resolveWithObject: true });
            const id = createHash('sha256').update(data).digest('hex').slice(0, 20);
            await writeFile(path.join(output, `${id}.webp`), data);
            images.push([id, info.width]);
            if (info.width < width) break;
        }
        manifest[`/images/articles/${entry.name}`] = images;
    } catch (error) {
        console.warn('Using Next Image for', entry.name, error.message);
    }
}
await writeFile('.local/article-cards.json', JSON.stringify(manifest));
console.log(`Prepared responsive thumbnails for ${Object.keys(manifest).length} article covers.`);
