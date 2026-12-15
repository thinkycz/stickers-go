import { test, expect, type Page } from '@playwright/test';
import { open, pdf as capture, button } from './helpers';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { blank, item } from '../../resources/js/sticker/model';
import type { Design } from '../../resources/js/sticker/model';

const local = createRequire(import.meta.url);
prepareZXingModule({
    overrides: {
        wasmBinary: Uint8Array.from(readFileSync(local.resolve('zxing-wasm/reader/zxing_reader.wasm'))).buffer,
    },
});
const pixels = 10;
async function directFile(page: Page, label: string) {
    const event = page.waitForEvent('download', { timeout: 10000 });
    await button(page, label).click();
    return readFileSync(await (await event).path());
}
async function render(page: Page, design: Design, direct = false) {
    await open(page, design);
    await button(page, 'Print preview').click();
    const data = direct ? await directFile(page, 'Download PDF') : await capture(page);
    const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const task = getDocument({
        data: new Uint8Array(data),
        useSystemFonts: true,
    });
    const pdf = await task.promise;
    expect(pdf.numPages).toBe(1);
    const sheet = await pdf.getPage(1);
    const viewport = sheet.getViewport({ scale: (pixels * 25.4) / 72 });
    const canvas = createCanvas(Math.round(viewport.width), Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    await sheet.render({
        canvas: canvas as unknown as HTMLCanvasElement,
        viewport,
    }).promise;
    const result = ctx.getImageData(0, 0, canvas.width, canvas.height);
    await task.destroy();
    return result;
}
for (const direct of [true, false])
    test('PDF decodes all vector barcode formats independently ' + direct, async ({ page }) => {
        page.once('dialog', async (dialog) => {
            expect(dialog.message()).toContain('Review warnings');
            await dialog.accept();
        });
        const d = blank('codes');
        Object.assign(d.sheet, { cols: 1, rows: 1, sw: 100000, sh: 180000 });
        const values = {
            code128: 'ABC-001',
            ean13: '4006381333931',
            ean8: '96385074',
            upca: '036000291452',
            qrcode: '0123456789',
        };
        for (const [i, format] of (Object.keys(values) as (keyof typeof values)[]).entries()) {
            const e = item('code', d.sheet);
            if (e.type !== 'code') throw Error();
            d.elements.push({
                ...e,
                format,
                value: values[format],
                x: 5000,
                y: 5000 + 34000 * i,
                w: 90000,
                h: 26000,
            });
        }
        const image = await render(page, d, direct);
        const codes = await readBarcodes(
            { width: image.width, height: image.height, colorSpace: 'srgb', data: Uint8ClampedArray.from(image.data) },
            { tryHarder: true },
        );
        expect(codes.map((c) => c.text.replace(/^0036000291452$/, '036000291452')).sort()).toEqual(
            Object.values(values).sort(),
        );
    });
for (const [paper, w, h] of [
    ['A3', 297, 420],
    ['A4', 210, 297],
    ['A5', 148, 210],
    ['Legal', 215.9, 355.6],
    ['Letter', 215.9, 279.4],
    ['custom landscape', 173.5, 102.75],
] as const) {
    test('PDF measured artwork and margins on ' + paper, async ({ page }) => {
        const d = blank('Geometry');
        Object.assign(d.sheet, {
            w: w * 1000,
            h: h * 1000,
            cols: 2,
            rows: 2,
            sw: 55000,
            sh: 30000,
            left: 12500,
            top: 11750,
            gx: 3700,
            gy: 5250,
        });
        const e = item('box', d.sheet);
        if (e.type !== 'box') throw Error();
        d.elements = [{ ...e, x: 0, y: 0, w: 55000, h: 30000, width: 0, fill: '#000000' }];
        const { width, height, data } = await render(page, d);
        const near = (v: number, mm: number) =>
            expect(Math.abs(v / pixels - mm), String(v / pixels) + ' vs ' + mm).toBeLessThanOrEqual(0.25);
        near(width, w);
        near(height, h);
        const edges = (length: number, offset: (i: number) => number, expected: number[]) => {
            const found: number[] = [];
            let ink = false;
            for (let i = 0; i < length; i++) {
                const black = data[offset(i) * 4]! < 128;
                if (black !== ink) found.push(i);
                ink = black;
            }
            expect(found).toHaveLength(expected.length);
            found.forEach((v, i) => near(v, expected[i]!));
        };
        for (const y of [20, 55]) edges(width, (i) => y * pixels * width + i, [12.5, 67.5, 71.2, 126.2]);
        for (const x of [20, 95]) edges(height, (i) => i * width + x * pixels, [11.75, 41.75, 47, 77]);
        edges(width, (i) => width * 4 + i, []);
    });
}
test('direct PDF and transparent PNG include Czech text and physical sizing', async ({ page }) => {
    page.on('console', (m) => {
        if (m.type() === 'error') console.log(m.text().slice(0, 200));
    });
    const d = blank('Tea');
    d.elements = [item('text', d.sheet, 'Čaj Việt')];
    const raster = await render(page, d, true);
    expect(raster.width).toBe(2100);
    expect(raster.data.some((v) => v < 80)).toBeTruthy();
    const png = await directFile(page, 'Label PNG');
    expect(png.readUInt32BE(16)).toBe(709);
    expect(png.readUInt32BE(20)).toBe(354);
    const density = png.indexOf('pHYs');
    expect(density).toBeGreaterThan(0);
    expect(png.readUInt32BE(density + 4)).toBe(11811);
    const ctx = createCanvas(709, 354).getContext('2d');
    ctx.drawImage(await loadImage(png), 0, 0);
    const pixels = ctx.getImageData(0, 0, 709, 354).data;
    expect(pixels[3]).toBe(0);
    expect(pixels.some((v, i) => i % 4 === 3 && v > 200)).toBeTruthy();
});

test('direct PDF places vector geometry within 0.25 mm', async ({ page }) => {
    const d = blank('Precision');
    const e = item('box', d.sheet);
    if (e.type !== 'box') throw Error();
    d.elements = [{ ...e, x: 0, y: 0, w: 60000, h: 30000, fill: '#000000', width: 0 }];
    const { width, height, data } = await render(page, d, true);
    expect(width).toBe(2100);
    expect(height).toBe(2970);
    const edges: number[] = [];
    let last = false;
    for (let x = 0; x < width; x++) {
        const black = data[(200 * width + x) * 4] < 128;
        if (black !== last) edges.push(x / 10);
        last = black;
    }
    expect(edges).toHaveLength(6);
    edges.forEach((v, i) => expect(Math.abs(v - [10, 70, 75, 135, 140, 200][i])).toBeLessThanOrEqual(0.25));
});
