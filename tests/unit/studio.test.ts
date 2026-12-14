import { describe, test, expect } from 'vite-plus/test';
import { blank, display, physical, slot, valid, fit, maximum, item } from '../../resources/js/sticker/model';
import { missingField, parse, substitute, paginate } from '../../resources/js/sticker/batch';
import { history } from '../../resources/js/sticker/history';
import { barcode } from '../../resources/js/sticker/barcode';
describe('studio', () => {
    test('physical measurements survive unit switching and excess space', () => {
        const s = blank('sample').sheet;
        for (const n of [1, 12123, 60000, 25400]) expect(physical(display(n, 'in'), 'in')).toBe(n);
        expect(slot(s, 23)).toEqual({ x: 140000, y: 255000 });
        s.sw = 20000;
        fit(s);
        expect(s.sw).toBe(20000);
        maximum(s);
        expect(s.cols).toBe(7);
        s.mode = 'auto';
        fit(s);
        expect(valid(s)).toBe(true);
        s.rows = 500;
        expect(valid(s)).toBe(false);
    });
    test('CSV preserves text, rejects bad rows and paginates quantities', () => {
        const d = blank('sample');
        const result = parse('sku;name;qty\n001;"a;b";24\n002;c;2');
        const pages = paginate(d, result.rows, 1, 'qty', new Set([0, 2]));
        expect(pages.map((p) => p.length)).toEqual([22, 4]);
        expect(substitute('{sku} {name} {sku} {row} {col} {number}', pages[0]![0]!.fields)).toBe('001 a;b 001 1 2 1');
        expect(() => parse('a,b\n1,2\n3')).toThrow();
        expect(() => paginate(d, [], 5001, '', new Set())).toThrow();
        expect(parse('sku\tname\n01\tTea').rows[0]!.sku).toBe('01');
    });
    test('one history entry restores the whole transform', () => {
        const d = blank('first'),
            stack = history();
        stack.push(d);
        d.name = 'last';
        const restored = stack.move(d);
        expect(restored.name).toBe('first');
        expect(stack.move(restored, true).name).toBe('last');
    });
    test('vector codes fail closed on invalid check digits', () => {
        const e = item('code', blank('x').sheet);
        if (e.type !== 'code') throw Error();
        e.format = 'ean13';
        expect(barcode(e, '123')).toBe('');
        expect(barcode(e, '4006381333931')).toContain('image/svg+xml');
    });
});

describe('batch boundaries', () => {
    test.each([100, 1000, 5000])('preserves order and padded identifiers for %i rows', (size) => {
        const d = blank('tags');
        const { rows } = parse(
            ['sku;name', ...Array.from({ length: size }, (_, i) => String(i).padStart(6, '0') + ';"Čaj; Trà"')].join(
                '\r\n',
            ),
        );
        const pages = paginate(d, rows, 1, '', new Set([0, 2]));
        expect(pages).toHaveLength(Math.ceil((size + 2) / 24));
        expect(pages[0]![0]!.pos).toBe(1);
        expect(pages.flat().map((cell) => cell.fields.sku)).toEqual(rows.map((row) => row.sku));
        expect(pages.at(-1)!.at(-1)!.fields.index).toBe(String(size));
    });
    test('rejects malformed or oversized data and non-decimal quantities', () => {
        expect(() => parse('a,b\n1,2\n3')).toThrow();
        expect(() => parse('a,b\n' + '1,2\n'.repeat(5001))).toThrow();
        for (const qty of ['0', '1.2', '-1', '1e2', '0x10', '5001', '']) {
            expect(() => paginate(blank('test'), [{ qty }], 1, 'qty', new Set())).toThrow();
        }
    });
    test('checks fields before substituting literal braces in imported values', () => {
        const fields = { name: '{ABC}' };
        expect(missingField('{name}', fields)).toBe(false);
        expect(missingField('{name} {missing}', fields)).toBe(true);
        expect(substitute('{name}', fields)).toBe('{ABC}');
    });
    test('barcode re-use respects format, caption and input', () => {
        const e = item('code', blank('x').sheet);
        if (e.type !== 'code') throw Error();
        const cache = new Map<string, string>();
        for (const value of ['0001', '0001', '0002']) barcode(e, value, cache);
        barcode({ ...e, caption: false }, '0001', cache);
        barcode({ ...e, format: 'qrcode' }, '0001', cache);
        expect(cache.size).toBe(4);
    });
});

import { documentSchema } from '../../resources/js/sticker/library';
import { samples } from '../../resources/js/sticker/templates';
import { job } from '../../resources/js/sticker/Print';
describe('portable projects', () => {
    test('preserves every built-in label', () => {
        for (const d of samples()) expect(documentSchema.parse(d)).toEqual(d);
    });
    test('rejects duplicate IDs, batch records, remote images and impossible paper', () => {
        const d = blank('Label');
        const e = item('text', d.sheet);
        for (const change of [
            { elements: [e, e] },
            { version: 3 },
            { rows: [] },
            { sheet: { ...d.sheet, cols: 400 } },
            { elements: [{ ...item('image', d.sheet), asset: 'https://example.com/image.png' }] },
        ])
            expect(documentSchema.safeParse({ ...d, ...change }).success).toBe(false);
    });
    test('caps expanded jobs including copies and page ranges', () => {
        const d = blank('Numbered');
        const b = { fields: [], rows: [] };
        const run = (count: number, copies = 1, from = 1, to = 0) => job(d, b, count, '', new Set(), from, to, copies);
        expect(run(5000).flat()).toHaveLength(5000);
        expect(run(2501, 2)).toEqual([]);
        expect(run(240, 2, 2, 3).map((p) => p[0].fields.number)).toEqual(['25', '49', '25', '49']);
        d.sheet.rows = d.sheet.cols = 1;
        expect(run(251)).toEqual([]);
        expect(run(250)).toHaveLength(250);
    });
});
import { stocks, arrangements } from '../../resources/js/sticker/Stock';
import { collectionTemplates } from '../../resources/js/sticker/templates';
import { snapAxis, transformed } from '../../resources/js/sticker/geometry';
test('catalog grids match A4 dimensions, pitch and quantities', () => {
    expect(new Set(stocks.map((o) => JSON.stringify(o.sheet))).size).toBeGreaterThanOrEqual(30);
    for (const { sheet: s, name } of stocks) {
        expect(valid(s), name).toBe(true);
        expect(s.w).toBe(210000);
        expect(s.h).toBe(297000);
        expect(slot(s, s.rows * s.cols - 1)).toEqual({ x: s.w - s.right - s.sw, y: s.h - s.bottom - s.sh });
    }
    const original = blank('plain').sheet;
    expect(arrangements(original)).toHaveLength(4);
    expect(original).toEqual(blank('plain').sheet);
});
test('all 36 curated templates are portable', () => {
    const library = collectionTemplates();
    expect(library).toHaveLength(36);
    for (const { d } of library) expect(documentSchema.parse(d)).toEqual(d);
});
test('nearest equal gap snaps and rotations preserve center', () => {
    const s = blank('x').sheet,
        e = { ...item('box', s), x: 10000, w: 10000, h: 5000 };
    const snap = snapAxis(
        'x',
        e,
        [
            { ...e, x: 0 },
            { ...e, x: 40000 },
        ],
        s,
        9800,
        300,
    );
    expect(snap.distance).toBe(10000);
    expect(snap.move).toBe(10000);
    expect(transformed(e, e, 1, 90)).toMatchObject({ angle: 90, x: e.x, y: e.y });
});
