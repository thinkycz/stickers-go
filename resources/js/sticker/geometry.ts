import { type Item, type Box, type Sheet } from './model';
export function bounds(items: Item[]): Box {
    const extents = items.map((e) => {
        const a = (e.angle * Math.PI) / 180,
            c = Math.abs(Math.cos(a)),
            s = Math.abs(Math.sin(a)),
            w = c * e.w + s * e.h,
            h = s * e.w + c * e.h;
        return { x: e.x + (e.w - w) / 2, y: e.y + (e.h - h) / 2, w, h };
    });
    const x = Math.min(...extents.map((b) => b.x)),
        y = Math.min(...extents.map((b) => b.y));
    return {
        x,
        y,
        w: Math.max(...extents.map((b) => b.x + b.w)) - x,
        h: Math.max(...extents.map((b) => b.y + b.h)) - y,
    };
}
export function expand(items: Item[], ids: string[]) {
    const groups = new Set(items.filter((e) => ids.includes(e.id) && e.group).map((e) => e.group));
    return items.filter((e) => ids.includes(e.id) || groups.has(e.group)).map((e) => e.id);
}
export function transformed(e: Item, b: Box, ratio: number, angle: number) {
    const a = (angle * Math.PI) / 180,
        c = Math.cos(a),
        r = Math.sin(a);
    const dx = e.x + e.w / 2 - b.x - b.w / 2,
        dy = e.y + e.h / 2 - b.y - b.h / 2;
    const w = Math.round(e.w * ratio),
        h = Math.round(e.h * ratio);
    const x = Math.round(b.x + ratio * (b.w / 2 + dx * c - dy * r) - w / 2),
        y = Math.round(b.y + ratio * (b.h / 2 + dx * r + dy * c) - h / 2);
    const next = { ...e, x, y, w, h, angle: (e.angle + angle) % 360 };
    if (next.type === 'text') next.size = Math.min(1000, next.size * ratio);
    if ('width' in next) next.width = Math.round(next.width * ratio);
    if (next.corner) next.corner = Math.round(next.corner * ratio);
    return next;
}
export function snapAxis(axis: 'x' | 'y', b: Box, others: Box[], s: Sheet, delta: number, tolerance: number) {
    const dim = axis === 'x' ? 'w' : 'h',
        limit = axis === 'x' ? s.sw : s.sh;
    const at = b[axis] + delta,
        length = b[dim];
    let nearest = tolerance,
        guide: number | undefined,
        distance: number | undefined,
        move = delta;
    function test(origin: number, position: number, gap?: number) {
        const diff = position - origin;
        if (Math.abs(diff) >= nearest) return;
        nearest = Math.abs(diff);
        move = delta + diff;
        guide = position;
        distance = gap;
    }
    if (tolerance) {
        const left = others.filter((o) => o[axis] + o[dim] <= at + tolerance).map((o) => o[axis] + o[dim]);
        const right = others.filter((o) => o[axis] >= at + length - tolerance).map((o) => o[axis]);
        const low = Math.max(0, ...left),
            high = Math.min(limit, ...right),
            gap = (high - low - length) / 2;
        if (gap >= 0) test(at, low + gap, gap);
        for (const o of [{ x: 0, y: 0, w: s.sw, h: s.sh }, ...others]) {
            for (const i of [0, 0.5, 1]) for (const j of [0, 0.5, 1]) test(at + i * length, o[axis] + j * o[dim]);
        }
    }
    return { move: Math.round(move), guide, distance };
}
