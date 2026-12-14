import { type Design, outside } from './model';
import { barcode } from './barcode';
import { substitute, missingField, type Row } from './batch';
export type Finding = { page: number; index: string; id: string; message: string; block: boolean };
export function review(d: Design, pages: { fields: Row }[][]) {
    const result: Finding[] = [],
        cache = new Map<string, string>(),
        seen = new Set<string>();
    for (const [page, cells] of pages.entries())
        for (const { fields } of cells)
            for (const e of d.elements) {
                if (e.hidden) continue;
                function issue(message: string, block = false) {
                    const key = e.id + message;
                    if (!seen.has(key)) {
                        seen.add(key);
                        result.push({ page, index: fields.index, id: e.id, message, block });
                    }
                }
                if (outside(e, d.sheet)) issue('Clipping risk');
                if (!('value' in e)) continue;
                if (missingField(e.value, fields)) {
                    issue('Missing field', true);
                    continue;
                }
                const value = substitute(e.value, fields);
                if (e.type === 'code') {
                    const src = barcode(e, value, cache);
                    if (!src) issue('Invalid code', true);
                    else {
                        const side = Math.min(e.w, e.h);
                        const modules =
                            e.format === 'code128'
                                ? 11 * (value.length + 2) + 13
                                : e.format === 'qrcode'
                                  ? 21 + 4 * Math.floor(value.length / 20)
                                  : 95;
                        const pitch = (e.format === 'qrcode' ? side : e.w) / modules;
                        if (pitch < 250 || side < 8000) issue('Small barcode');
                        const pad = pitch * (e.format === 'qrcode' ? 4 : 10);
                        if (
                            Math.min(e.x, e.y, d.sheet.sw - e.x - e.w, d.sheet.sh - e.y - e.h) < pad ||
                            d.elements.some(
                                (o) =>
                                    o !== e &&
                                    !o.hidden &&
                                    o.x < e.x + e.w + pad &&
                                    o.y < e.y + e.h + pad &&
                                    o.x + o.w > e.x - pad &&
                                    o.y + o.h > e.y - pad &&
                                    !(o.type === 'box' && o.w === d.sheet.sw && o.h === d.sheet.sh),
                            )
                        )
                            issue('Check quiet zone');
                    }
                }
            }
    return result.sort((a, b) => Number(b.block) - Number(a.block));
}
