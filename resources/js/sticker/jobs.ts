import { paginate } from './batch';
import type { Batch } from './Print';
import { slot, type Design, type Sheet } from './model';
import { z } from 'zod';
import { documentSchema } from './library';
export function job(
    d: Design,
    b: Batch,
    quantity: number,
    column: string,
    skip: Set<number>,
    from: number,
    to: number,
    copies: number,
) {
    try {
        const all = paginate(d, b.rows, quantity, column, skip);
        if (from < 1 || from > all.length || to > all.length || (to && to < from) || copies < 1 || copies > 50)
            return [];
        const chosen = all.slice(from - 1, to || undefined);
        if (chosen.length * copies > 250 || chosen.reduce((n, page) => n + page.length, 0) * copies > 5000) return [];
        return Array.from({ length: copies }, () => chosen).flat();
    } catch {
        return [];
    }
}

export type Page = ReturnType<typeof paginate>[number];
export function usage(s: Sheet, pages: Page[]) {
    const total = pages.length * s.rows * s.cols;
    const labels = pages.reduce((n, p) => n + p.length, 0);
    const skipped = pages.reduce((n, p) => n + (p[0]?.skipped ?? 0), 0);
    return { labels, skipped, unused: total - labels - skipped, percent: Math.round((100 * labels) / (total || 1)) };
}
export function fitsPaper(s: Sheet, padding: number, dx: number, dy: number, scale: number) {
    const last = slot(s, s.cols * s.rows - 1);
    return (
        (s.cols === 1 || s.gx >= 2 * padding) &&
        (s.rows === 1 || s.gy >= 2 * padding) &&
        ((s.left - padding) * scale) / 100 + dx * 1000 >= 0 &&
        ((s.top - padding) * scale) / 100 + dy * 1000 >= 0 &&
        ((last.x + s.sw + padding) * scale) / 100 + dx * 1000 <= s.w &&
        ((last.y + s.sh + padding) * scale) / 100 + dy * 1000 <= s.h
    );
}
export function cropPath(s: Sheet, bleed: number) {
    const a = bleed + 250,
        b = a + 1500;
    return [0, s.sw]
        .flatMap((x) =>
            [0, s.sh].map((y) => {
                const sx = x ? 1 : -1,
                    sy = y ? 1 : -1;
                return (
                    'M' +
                    (x + sx * a) +
                    ' ' +
                    y +
                    'H' +
                    (x + sx * b) +
                    ' M' +
                    x +
                    ' ' +
                    (y + sy * a) +
                    'V' +
                    (y + sy * b)
                );
            }),
        )
        .join(' ');
}
const count = z.int().min(0).max(5000);
export const configuration = z
    .strictObject({
        name: z.string().trim().min(1).max(80),
        sheet: documentSchema.shape.sheet,
        quantity: count.positive(),
        column: z.string(),
        fields: z.array(z.string()),
        copies: count.min(1).max(50),
        from: count.positive(),
        to: count,
        skip: z.array(count),
        profile: z.string(),
        cut: z.boolean(),
        safe: z.int().min(0).max(50000),
        bleed: z.int().min(0).max(50000),
        marks: z.boolean(),
        dpi: z.union([z.literal(150), z.literal(300), z.literal(600)]),
        transparent: z.boolean(),
    })
    .refine((v) => v.skip.every((n) => n < v.sheet.cols * v.sheet.rows));
export type Configuration = z.infer<typeof configuration>;
