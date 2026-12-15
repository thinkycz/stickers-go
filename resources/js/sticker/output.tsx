import { cropPath } from './jobs';
import { renderToStaticMarkup } from 'react-dom/server';
import { create, type Font } from 'fontkit';
import { jsPDF } from 'jspdf';
import 'svg2pdf.js';
import { Artwork } from './Artwork';
import { slot, type Design } from './model';
import type { Row } from './batch';
import type { Profile } from './Profiles';

const urls = import.meta.glob<string>(
    '/node_modules/@fontsource-variable/*/files/*-{latin,latin-ext,vietnamese}-wght-normal.woff2',
    { query: '?url', import: 'default', eager: true },
);
import tea from '@fontsource/noto-sans-jp/files/noto-sans-jp-104-700-normal.woff2?url';
const fonts = new Map<string, Promise<Font>>();
function font(url: string, weight: number) {
    const key = url + weight;
    if (!fonts.has(key))
        fonts.set(
            key,
            fetch(url).then(async (r) => {
                const base = create(new Uint8Array(await r.arrayBuffer()) as Buffer) as Font;
                return base.variationAxes?.wght ? base.getVariation({ wght: weight }) : base;
            }),
        );
    return fonts.get(key)!;
}
const ns = 'http://www.w3.org/2000/svg';
function node(tag: string, attrs: Record<string, string | number>) {
    const n = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    return n;
}
async function outline(text: SVGTextElement) {
    const name = text.getAttribute('font-family')!.split(' Variable')[0].toLowerCase().replaceAll(' ', '-');
    const family = name === 'serif' ? 'playfair-display' : name;
    const size = Number(text.getAttribute('font-size')),
        weight = Number(text.getAttribute('font-weight')),
        tracking = Number(text.getAttribute('letter-spacing'));
    const faces = await Promise.all(
        Object.entries(urls)
            .filter(([k]) => k.includes('/' + family + '/'))
            .sort(([a], [b]) => a.length - b.length)
            .map(([, url]) => font(url, weight)),
    );
    if (!faces.length) throw Error('font');
    if (text.textContent?.includes('茶')) faces.push(await font(tea, 700));
    const lines = node('g', { fill: text.getAttribute('fill')! });
    for (const span of text.querySelectorAll('tspan')) {
        let cursor = 0;
        const line = node('g', {});
        const chunks: { face: Font; value: string }[] = [];
        for (const ch of (span.textContent ?? '').normalize('NFC')) {
            const face = faces.find((f) => f.hasGlyphForCodePoint(ch.codePointAt(0)!));
            if (!face) throw Error('glyph ' + ch);
            const last = chunks.at(-1);
            if (last?.face === face) last.value += ch;
            else chunks.push({ face, value: ch });
        }
        for (const { face, value } of chunks) {
            const scale = size / face.unitsPerEm;
            const { glyphs, positions } = face.layout(value);
            glyphs.forEach((g, i) => {
                const p = positions[i];
                const path = g.path.toSVG();
                if (path)
                    line.append(
                        node('path', {
                            d: path,
                            transform:
                                'translate(' +
                                (cursor + p.xOffset * scale) +
                                ' ' +
                                -p.yOffset * scale +
                                ') scale(' +
                                scale +
                                ' ' +
                                -scale +
                                ')',
                        }),
                    );
                cursor += p.xAdvance * scale + tracking;
            });
        }
        const anchor = text.getAttribute('text-anchor'),
            x = Number(span.getAttribute('x')) - (anchor === 'end' ? cursor : anchor === 'middle' ? cursor / 2 : 0);
        line.setAttribute('transform', 'translate(' + x + ' ' + span.getAttribute('y') + ')');
        const decoration = text.getAttribute('text-decoration');
        if (decoration && decoration !== 'none')
            line.append(
                node('rect', {
                    x: 0,
                    y: size * (decoration === 'underline' ? 0.1 : -0.32),
                    width: Math.max(0, cursor),
                    height: size * 0.045,
                }),
            );
        lines.append(line);
    }
    text.replaceWith(lines);
}
type Cell = { fields: Row; pos: number };
type Options = Profile & {
    d: Design;
    pages: Cell[][];
    cut: boolean;
    bleed: number;
    marks: boolean;
    format: 'pdf' | 'sheet' | 'label';
    dpi: number;
    transparent: boolean;
    signal: AbortSignal;
    progress: (n: number) => void;
};
async function paint(d: Design, fields: Row) {
    const markup = renderToStaticMarkup(<Artwork d={d} fields={fields} />);
    const svg = new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement;
    if (svg.localName !== 'svg') throw Error('svg');
    for (const text of svg.querySelectorAll('text')) await outline(text);
    for (const image of svg.querySelectorAll('image')) {
        const src = image.getAttribute('href')!;
        if (src.startsWith('data:image/svg+xml;')) {
            const code = new DOMParser().parseFromString(
                decodeURIComponent(src.slice(src.indexOf(',') + 1)),
                'image/svg+xml',
            ).documentElement;
            code.setAttribute('width', image.getAttribute('width')!);
            code.setAttribute('height', image.getAttribute('height')!);
            image.replaceWith(code);
        } else image.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', src);
    }
    return svg;
}
export async function makeFile({
    d,
    pages,
    dx,
    dy,
    scale,
    cut,
    bleed,
    marks,
    format,
    dpi,
    transparent,
    signal,
    progress,
}: Options) {
    const s = d.sheet,
        label = format === 'label',
        w = label ? s.sw : s.w,
        h = label ? s.sh : s.h;
    const orientation = w > h ? 'landscape' : 'portrait';
    const paper = [w / 1000, h / 1000] as [number, number];
    const pdf = format === 'pdf' ? new jsPDF({ orientation, unit: 'mm', format: paper, compress: true }) : null;
    const total = pages.reduce((n, p) => n + p.length, 0);
    let done = 0;
    for (const [index, page] of pages.entries()) {
        const root = node('svg', { xmlns: ns, width: w, height: h, viewBox: '0 0 ' + w + ' ' + h });
        const group = node('g', {
            transform: label
                ? 'translate(0 0)'
                : 'translate(' + dx * 1000 + ' ' + dy * 1000 + ') scale(' + scale / 100 + ')',
        });
        root.append(group);
        for (const cell of page) {
            signal.throwIfAborted();
            const { x, y } = label ? { x: 0, y: 0 } : slot(s, cell.pos);
            const svg = await paint(d, cell.fields);
            const box = node('g', { transform: 'translate(' + x + ' ' + y + ')' });
            const key = 'clip' + index + '-' + cell.pos;
            const shape = {
                width: s.sw,
                height: s.sh,
                rx: s.shape === 'circle' ? s.sw / 2 : s.shape === 'round' ? s.sw * 0.08 : 0,
                ry: s.shape === 'circle' ? s.sh / 2 : s.shape === 'round' ? s.sh * 0.15 : 0,
            };
            const clip = node('clipPath', { id: key });
            clip.append(node('rect', shape));
            const defs = node('defs', {});
            defs.append(clip);
            root.append(defs);
            const art = node('g', { 'clip-path': 'url(#' + key + ')' });
            const inset = label ? 0 : bleed;
            if (inset) {
                clip.firstElementChild!.setAttribute('x', String(-inset));
                clip.firstElementChild!.setAttribute('y', String(-inset));
                clip.firstElementChild!.setAttribute('width', String(s.sw + 2 * inset));
                clip.firstElementChild!.setAttribute('height', String(s.sh + 2 * inset));
                const expanded = node('g', {
                    transform:
                        'translate(' +
                        -inset +
                        ' ' +
                        -inset +
                        ') scale(' +
                        (1 + (2 * inset) / s.sw) +
                        ' ' +
                        (1 + (2 * inset) / s.sh) +
                        ')',
                });
                expanded.append(...Array.from(svg.children));
                art.append(expanded);
            } else art.append(...Array.from(svg.children));
            box.append(art);
            if (cut && !label)
                box.append(node('rect', { ...shape, fill: 'none', stroke: '#111111', 'stroke-width': 150 }));
            if (marks && !label)
                box.append(
                    node('path', { d: cropPath(s, bleed), stroke: '#111111', 'stroke-width': 100, fill: 'none' }),
                );
            group.append(box);
            if (++done % 8 === 0) {
                progress(done / total);
                await new Promise((r) => setTimeout(r, 0));
            }
        }
        if (pdf) {
            if (index) pdf.addPage(paper, orientation);
            await pdf.svg(root, { width: w / 1000, height: h / 1000 });
        } else {
            const canvas = document.createElement('canvas'),
                pw = Math.round((w * dpi) / 25400),
                ph = Math.round((h * dpi) / 25400);
            if (pw * ph > 90000000 || Math.max(pw, ph) > 16384) throw Error('size');
            canvas.width = pw;
            canvas.height = ph;
            const ctx = canvas.getContext('2d')!;
            if (!transparent || !label) {
                ctx.fillStyle = '#fff';
                ctx.fillRect(0, 0, pw, ph);
            }
            root.setAttribute('width', String(pw));
            root.setAttribute('height', String(ph));
            const img = new Image();
            img.src = URL.createObjectURL(
                new Blob([new XMLSerializer().serializeToString(root)], { type: 'image/svg+xml' }),
            );
            try {
                await img.decode();
                ctx.drawImage(img, 0, 0, pw, ph);
            } finally {
                URL.revokeObjectURL(img.src);
            }
            const blob = await new Promise<Blob>((resolve, reject) =>
                canvas.toBlob((b) => (b ? resolve(b) : reject(Error())), 'image/png'),
            );
            return density(blob, dpi);
        }
        progress(done / total);
        await new Promise((r) => setTimeout(r, 0));
    }
    return pdf!.output('blob');
}

// Canvas encoders default to 96 dpi. Write the physical pixel density before IDAT.
async function density(blob: Blob, dpi: number) {
    const data = await blob.arrayBuffer(),
        view = new DataView(data);
    const chunk = new Uint8Array(21),
        v = new DataView(chunk.buffer);
    v.setUint32(0, 9);
    v.setUint32(4, 0x70485973);
    const ppm = Math.round(dpi / 0.0254);
    v.setUint32(8, ppm);
    v.setUint32(12, ppm);
    chunk[16] = 1;
    let crc = 0xffffffff;
    for (const byte of chunk.slice(4, 17)) {
        crc ^= byte;
        for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
    v.setUint32(17, crc ^ 0xffffffff);
    let off = 8;
    while (view.getUint32(off + 4) !== 0x49444154 && view.getUint32(off + 4) !== 0x70485973)
        off += 12 + view.getUint32(off);
    const skip = view.getUint32(off + 4) === 0x70485973 ? 21 : 0;
    return new Blob([data.slice(0, off), chunk, data.slice(off + skip)], { type: 'image/png' });
}
