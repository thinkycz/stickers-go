import Papa from 'papaparse';
import type { Design } from './model';
export type Row = Record<string, string>;
export function parse(input: string) {
    const { data, errors } = Papa.parse<string[]>(input.replace(/^\uFEFF/, ''), {
        skipEmptyLines: 'greedy',
        delimitersToGuess: [',', ';', '\t', '|'],
    });
    if (data.length > 5001) throw Error('tooMany');
    const fields = (data.shift() ?? []).map((v) => v.trim());
    if (
        errors.some((e) => e.code !== 'UndetectableDelimiter') ||
        !fields.length ||
        !data.length ||
        new Set(fields).size !== fields.length ||
        fields.some((k) => !k || /[{}]/.test(k) || ['row', 'col', 'index', 'number'].includes(k))
    )
        throw Error('invalid');
    return {
        fields,
        rows: data.map((cells, i) => {
            if (cells.length !== fields.length) throw Error(String(i + 2));
            return Object.fromEntries(fields.map((f, j) => [f, cells[j] ?? ''])) as Row;
        }),
    };
}
export function missingField(template: string, fields: Row) {
    return Array.from(template.matchAll(/\{([^{}]+)\}/g)).some(
        ([, key]) => !Object.prototype.hasOwnProperty.call(fields, key!),
    );
}
export function substitute(value: string, fields: Row) {
    return value.replace(/\{([^{}]+)\}/g, (token, key: string) =>
        Object.prototype.hasOwnProperty.call(fields, key) ? fields[key]! : token,
    );
}
export function variables(d: Design, row: Row, index: number, pos: number): Row {
    return {
        ...row,
        row: String(Math.floor(pos / d.sheet.cols) + 1),
        col: String((pos % d.sheet.cols) + 1),
        index: String(index + 1),
        number: String(d.start + index * d.step),
    };
}
export function paginate(d: Design, rows: Row[], quantity: number, column: string, skipped: Set<number>) {
    const count = d.sheet.rows * d.sheet.cols;
    const pages: { pos: number; fields: Row; source: number; skipped: number }[][] = [];
    let pos = 0,
        index = 0;
    for (const [source, row] of (rows.length ? rows : [{} as Row]).entries()) {
        if (column && !/^\d+$/.test(row[column]?.trim() ?? '')) throw Error('quantity');
        const n = column ? Number(row[column]) : quantity;
        if (!Number.isInteger(n) || n < 1 || n + index > 5000) throw Error('quantity');
        for (let j = 0; j < n; j++) {
            while (pos < count && skipped.has(pos)) pos++;
            if (pos % count === 0 || pages.length === 0) pages.push([]);
            pages.at(-1)!.push({
                pos: pos % count,
                source: rows.length ? source + 1 : 0,
                skipped: pos < count ? skipped.size : 0,
                fields: variables(d, row, index++, pos % count),
            });
            pos++;
        }
    }
    return pages;
}
