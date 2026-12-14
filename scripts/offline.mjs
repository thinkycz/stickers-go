import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createCanvas, loadImage } from '@napi-rs/canvas';
const image = await loadImage(readFileSync('public/sticker.svg'));
for (const size of [192, 512]) {
    const canvas = createCanvas(size, size);
    canvas.getContext('2d').drawImage(image, 0, 0, size, size);
    writeFileSync('public/icon-' + size + '.png', canvas.toBuffer('image/png'));
}
const assets = [
    '/sticker.svg',
    '/icon-192.png',
    '/icon-512.png',
    '/app.webmanifest',
    ...readdirSync('public/build/assets')
        .filter((f) => !f.endsWith('.map'))
        .map((f) => '/build/assets/' + f),
];
const source = readFileSync('resources/offline.js', 'utf8');
const hash = createHash('sha256')
    .update(source)
    .update(JSON.stringify(assets))
    .update(readFileSync('resources/views/app.html'))
    .update(readFileSync('public/app.webmanifest'))
    .update(readFileSync('public/sticker.svg'))
    .digest('hex')
    .slice(0, 16);
writeFileSync('public/sw.js', 'const version="stickers-' + hash + '",files=' + JSON.stringify(assets) + ';\n' + source);
