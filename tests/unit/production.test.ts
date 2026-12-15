import { test, expect } from 'vite-plus/test';
import { blank, item } from '../../resources/js/sticker/model';
import { review } from '../../resources/js/sticker/preflight';
import { job, usage, fitsPaper } from '../../resources/js/sticker/jobs';
test('source rows, skipped positions, copies and ranges', () => {
    const d = blank('Rows');
    d.elements = [item('text', d.sheet, '{missing}')];
    const pages = job(d, { fields: ['qty'], rows: [{ qty: '2' }, { qty: '1' }] }, 1, 'qty', new Set([0, 2]), 1, 0, 2);
    expect(review(d, pages).map((f) => f.source)).toEqual([1, 1, 2, 1, 1, 2]);
    expect(usage(d.sheet, pages)).toMatchObject({ labels: 6, skipped: 4, unused: 38 });
});
test('bleed respects margins, gap and calibration', () => {
    const s = blank('Stock').sheet;
    s.gx = 0;
    expect(fitsPaper(s, 500, 0, 0, 100)).toBe(false);
    expect(fitsPaper(s, 0, 0, 0, 100)).toBe(true);
    expect(fitsPaper(s, 0, -100, 0, 100)).toBe(false);
});
