export type Unit = 'mm' | 'in';
export interface Sheet {
    w: number;
    h: number;
    sw: number;
    sh: number;
    left: number;
    right: number;
    top: number;
    bottom: number;
    gx: number;
    gy: number;
    cols: number;
    rows: number;
    shape: 'rect' | 'round' | 'circle';
    unit: Unit;
    mode: 'fixed' | 'auto';
}
export interface Box {
    x: number;
    y: number;
    w: number;
    h: number;
}
export type Item = Box & {
    id: string;
    angle: number;
    hidden: boolean;
    locked: boolean;
    group?: string;
    alpha?: number;
    shadow?: boolean;
    corner?: number;
    back?: string;
    border?: string;
    borderWidth?: number;
    motif?: string;
} & (
        | {
              type: 'text';
              value: string;
              font: string;
              color: string;
              size: number;
              minSize?: number;
              weight: number;
              align: 'start' | 'middle' | 'end';
              leading: number;
              tracking?: number;
              wrap?: boolean;
              decoration?: 'none' | 'underline' | 'line-through';
          }
        | {
              type: 'code';
              value: string;
              format: 'code128' | 'ean13' | 'ean8' | 'upca' | 'qrcode';
              caption: boolean;
          }
        | {
              type: 'box' | 'ellipse' | 'line';
              fill: string;
              stroke: string;
              width: number;
              outline: boolean;
          }
        | {
              type: 'image';
              asset: number | string;
              contain: boolean;
              crop?: number;
              focusX?: number;
              focusY?: number;
              opacity: number;
          }
    );
export interface Design {
    version: 1 | 2 | 3;
    name: string;
    sheet: Sheet;
    elements: Item[];
    favourite: boolean;
    template: boolean;
    start: number;
    step: number;
}
export const papers: Record<string, [number, number]> = {
    A4: [210000, 297000],
    A5: [148000, 210000],
    A3: [297000, 420000],
    Letter: [215900, 279400],
    Legal: [215900, 355600],
};
export const clone = <T>(d: T): T => JSON.parse(JSON.stringify(d));
export const factor = (unit: Unit) => (unit === 'mm' ? 1000 : 25400);
export const display = (v: number, unit: Unit) => +(v / factor(unit)).toFixed(5);
export const physical = (v: number, unit: Unit) => Math.round(v * factor(unit));
export function blank(name: string, unit: Unit = 'mm'): Design {
    return {
        version: 2,
        name,
        template: false,
        favourite: false,
        start: 1,
        step: 1,
        elements: [],
        sheet: {
            w: 210000,
            h: 297000,
            sw: 60000,
            sh: 30000,
            left: 10000,
            right: 10000,
            top: 10000,
            bottom: 10000,
            gx: 5000,
            gy: 5000,
            rows: 8,
            cols: 3,
            unit,
            shape: 'rect',
            mode: 'fixed',
        },
    };
}
export function fit(s: Sheet) {
    if (s.mode === 'auto') {
        s.sw = Math.floor((s.w - s.left - s.right + s.gx) / Math.max(1, s.cols)) - s.gx;
        s.sh = Math.floor((s.h - s.top - s.bottom + s.gy) / Math.max(1, s.rows)) - s.gy;
        if (s.shape === 'circle') s.sw = s.sh = Math.min(s.sw, s.sh);
    } else if (s.shape === 'circle') s.sh = s.sw;
}
export function maximum(s: Sheet) {
    s.mode = 'fixed';
    s.cols = Math.max(1, Math.floor((s.w - s.left - s.right + s.gx) / Math.max(1, s.sw + s.gx)));
    s.rows = Math.max(1, Math.floor((s.h - s.top - s.bottom + s.gy) / Math.max(1, s.sh + s.gy)));
}
export function free(s: Sheet) {
    return [
        s.w - s.left - s.right - s.sw * s.cols - s.gx * (s.cols - 1),
        s.h - s.top - s.bottom - s.sh * s.rows - s.gy * (s.rows - 1),
    ];
}
export function valid(s: Sheet) {
    return (
        [s.w, s.h, s.sw, s.sh].every((v) => Number.isInteger(v) && v >= 100 && v <= 2000000) &&
        [s.left, s.right, s.top, s.bottom, s.gx, s.gy, ...free(s)].every(
            (v) => Number.isInteger(v) && v >= 0 && v <= 2000000,
        ) &&
        [s.cols, s.rows].every((n) => Number.isInteger(n) && n >= 1 && n <= 100) &&
        s.cols * s.rows <= 500 &&
        (s.shape !== 'circle' || s.sw === s.sh)
    );
}
export function slot(s: Sheet, i: number) {
    return {
        x: s.left + (i % s.cols) * (s.sw + s.gx),
        y: s.top + Math.floor(i / s.cols) * (s.sh + s.gy),
    };
}
export function outside(e: Item, s: Sheet) {
    if (e.type === 'ellipse' && s.shape === 'circle' && e.w === e.h) {
        return Math.hypot(e.x + e.w / 2 - s.sw / 2, e.y + e.h / 2 - s.sh / 2) + e.w / 2 > s.sw / 2 + 1;
    }
    const a = (e.angle * Math.PI) / 180;
    return [-1, 1].some((i) =>
        [-1, 1].some((j) => {
            const x = e.x + e.w / 2 + (i * e.w * Math.cos(a) - j * e.h * Math.sin(a)) / 2;
            const y = e.y + e.h / 2 + (j * e.h * Math.cos(a) + i * e.w * Math.sin(a)) / 2;
            return s.shape === 'circle'
                ? Math.hypot(x - s.sw / 2, y - s.sh / 2) > s.sw / 2 + 1
                : x < -1 || y < -1 || x > s.sw + 1 || y > s.sh + 1;
        }),
    );
}
export function item(type: Item['type'], s: Sheet, value = 'Label'): Item {
    const w = Math.max(100, Math.round(s.sw * 0.75)),
        h = Math.max(100, Math.round(s.sh * (type === 'line' ? 0.02 : type === 'text' ? 0.36 : 0.5)));
    const base = {
        id: crypto.randomUUID(),
        angle: 0,
        hidden: false,
        locked: false,
        w,
        h,
        x: Math.floor((s.sw - w) / 2),
        y: Math.floor((s.sh - h) / 2),
    };
    switch (type) {
        case 'text':
            return {
                ...base,
                type,
                value,
                size: Math.max(1, Math.min(14, Math.floor(h / 440))),
                weight: 700,
                font: 'Hanken Grotesk',
                color: '#143432',
                align: 'middle',
                leading: 1.15,
            };
        case 'code':
            return {
                ...base,
                type,
                format: 'code128',
                value: '12345678',
                caption: true,
            };
        case 'image':
            return { ...base, type, asset: '', contain: true, opacity: 1 };
        default:
            return {
                ...base,
                type,
                fill: '#b9eee1',
                stroke: '#0f766e',
                outline: false,
                width: 350,
            };
    }
}
