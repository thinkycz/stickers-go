import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { bounds, snapAxis, transformed } from './geometry';
import type { Design, Item } from './model';
import type { Row } from './batch';
export type CanvasProps = {
    d: Design;
    ids: string[];
    select: (ids: string[]) => void;
    commit: (next: Design, before: Design) => void;
    preview: (d: Design) => void;
    fields: Row;
    inspect: () => void;
    zoomCommand: React.RefObject<((label: string) => void) | null>;
    action: (command: string) => void;
};
type Point = { x: number; y: number };
type Drag = { mode: string; start: Point; original: Design; pan: Point; ids: string[]; target?: Item; next?: Design };
export function useGestures({ d, ids, select, commit, preview }: CanvasProps) {
    const ref = useRef<HTMLDivElement>(null),
        drag = useRef<Drag | null>(null);
    const [size, resize] = useState({ w: 0, h: 0 }),
        [zoom, setZoom] = useState(1),
        [pan, setPan] = useState({ x: 0, y: 0 }),
        [hand, setHand] = useState(false),
        [snap, setSnap] = useState(true),
        [editing, edit] = useState('');
    const s = d.sheet,
        scale = Math.min((size.w * 0.76) / s.sw, (size.h * 0.64) / s.sh) * zoom || 0.001,
        w = s.sw * scale,
        h = s.sh * scale;
    useEffect(() => {
        const observer = new ResizeObserver(([e]) => resize({ w: e.contentRect.width, h: e.contentRect.height }));
        observer.observe(ref.current!);
        return () => observer.disconnect();
    }, []);
    const [menu, context] = useState<Point>(),
        [marquee, mark] = useState<{ x: number; y: number; w: number; h: number }>(),
        [guides, guide] = useState<{ x?: number; y?: number; dx?: number; dy?: number }>({});
    const space = useRef(false),
        pointers = useRef(new Map<number, Point>()),
        pinch = useRef<{ length: number; zoom: number; center: Point; pan: Point } | null>(null);
    const chosen = d.elements.filter((e) => ids.includes(e.id) && !e.hidden),
        free = chosen.filter((e) => !e.locked);
    const box = free.length ? bounds(free) : null;
    const handles = free.length > 1 && box ? [{ ...free[0], ...box, angle: 0 }] : chosen;
    useEffect(() => {
        function down(e: KeyboardEvent) {
            if (
                e.code === 'Space' &&
                !(e.target instanceof HTMLElement && e.target.closest('input,textarea,select,button'))
            ) {
                space.current = true;
                e.preventDefault();
            }
        }
        function up() {
            space.current = false;
        }
        window.addEventListener('keydown', down);
        window.addEventListener('keyup', up);
        window.addEventListener('blur', up);
        return () => {
            window.removeEventListener('keydown', down);
            window.removeEventListener('keyup', up);
            window.removeEventListener('blur', up);
        };
    }, []);
    function relative(x: number, y: number) {
        const rect = ref.current!.getBoundingClientRect();
        return { x: x - rect.left - size.w / 2, y: y - rect.top - size.h / 2 };
    }
    function zoomAt(n: number, p: Point, origin = p, base = pan, previous = zoom) {
        const z = Math.max(0.08, Math.min(32, n));
        setZoom(z);
        setPan({ x: p.x - ((origin.x - base.x) * z) / previous, y: p.y - ((origin.y - base.y) * z) / previous });
    }
    function fingers() {
        const [a, b] = Array.from(pointers.current.values());
        return {
            length: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
            center: relative((a.x + b.x) / 2, (a.y + b.y) / 2),
        };
    }
    function start(ev: PointerEvent, mode: string, target?: Item) {
        if (ev.button > 1) return;
        context(undefined);
        ev.stopPropagation();
        const start = { x: ev.clientX, y: ev.clientY };
        ev.currentTarget.setPointerCapture(ev.pointerId);
        pointers.current.set(ev.pointerId, start);
        if (pointers.current.size >= 2) {
            if (drag.current?.next) preview(drag.current.original);
            drag.current = null;
            mark(undefined);
            guide({});
            pinch.current = { ...fingers(), zoom, pan };
            return;
        }
        let selected = ids;
        if (hand || space.current || ev.button === 1) mode = 'pan';
        else if (target) {
            if (ev.shiftKey && mode === 'move') {
                select(
                    ids.includes(target.id)
                        ? ids.filter(
                              (i) =>
                                  i !== target.id &&
                                  (!target.group || d.elements.find((e) => e.id === i)?.group !== target.group),
                          )
                        : [...ids, target.id],
                );
                return;
            }
            if (!ids.includes(target.id)) selected = [target.id];
            const group = target.group;
            if (group)
                selected = [...new Set([...selected, ...d.elements.filter((e) => e.group === group).map((e) => e.id)])];
            select(selected);
        } else {
            mode = 'marquee';
            if (!ev.shiftKey) select([]);
        }
        drag.current = { mode, start, original: d, pan, ids: selected, target };
    }
    function move(ev: PointerEvent) {
        if (!pointers.current.has(ev.pointerId)) return;
        pointers.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
        const pin = pinch.current;
        if (pin && pointers.current.size >= 2) {
            const f = fingers();
            zoomAt((pin.zoom * f.length) / pin.length, f.center, pin.center, pin.pan, pin.zoom);
            return;
        }
        const g = drag.current;
        if (!g) return;
        const x = ev.clientX - g.start.x,
            y = ev.clientY - g.start.y,
            dx = x / scale,
            dy = y / scale;
        if (g.mode === 'pan') {
            setPan({ x: g.pan.x + x, y: g.pan.y + y });
            return;
        }
        const start = relative(g.start.x, g.start.y),
            px = (start.x - pan.x) / scale + s.sw / 2,
            py = (start.y - pan.y) / scale + s.sh / 2;
        if (g.mode === 'marquee') {
            const area = { x: Math.min(px, px + dx), y: Math.min(py, py + dy), w: Math.abs(dx), h: Math.abs(dy) };
            mark(area);
            const found = g.original.elements.filter((e) => {
                if (e.hidden || e.locked) return false;
                const b = bounds([e]);
                return b.x >= area.x && b.y >= area.y && b.x + b.w <= area.x + area.w && b.y + b.h <= area.y + area.h;
            });
            select([...(ev.shiftKey ? g.ids : []), ...found.map((e) => e.id)]);
            return;
        }
        const moving = g.original.elements.filter((e) => g.ids.includes(e.id) && !e.locked && !e.hidden);
        if (!moving.length) return;
        const b = bounds(moving),
            cx = b.x + b.w / 2,
            cy = b.y + b.h / 2;
        const others = g.original.elements.filter((e) => !g.ids.includes(e.id) && !e.hidden).map((e) => bounds([e]));
        const tol = snap && !ev.altKey ? 6 / scale : 0;
        const horizontal = snapAxis('x', b, others, s, dx, tol),
            vertical = snapAxis('y', b, others, s, dy, tol);
        if (g.mode === 'move')
            guide({ x: horizontal.guide, y: vertical.guide, dx: horizontal.distance, dy: vertical.distance });
        const turn = ((Math.atan2(py + dy - cy, px + dx - cx) - Math.atan2(py - cy, px - cx)) * 180) / Math.PI;
        const ratio = Math.max(
            ...moving.map((e) => 100 / Math.min(e.w, e.h)),
            Math.min(
                ...moving.map((e) => 2000000 / Math.max(e.w, e.h)),
                1 + (b.w * dx + b.h * dy) / (b.w * b.w + b.h * b.h),
            ),
        );
        const next = {
            ...g.original,
            elements: g.original.elements.map((e) => {
                if (!moving.includes(e)) return e;
                if (g.mode === 'rotate')
                    return transformed(e, b, 1, ev.shiftKey ? Math.round(turn / 15) * 15 : Math.round(turn));
                if (g.mode === 'resize') {
                    if (moving.length > 1 || ev.shiftKey || e.angle) return transformed(e, b, ratio, 0);
                    return {
                        ...e,
                        w: Math.max(100, Math.min(2000000, Math.round(e.w + dx))),
                        h: Math.max(100, Math.min(2000000, Math.round(e.h + dy))),
                    };
                }
                return { ...e, x: e.x + horizontal.move, y: e.y + vertical.move };
            }),
        };
        g.next = next;
        preview(next);
    }
    function finish(ev: PointerEvent, cancel = false) {
        pointers.current.delete(ev.pointerId);
        if (pointers.current.size < 2) pinch.current = null;
        const g = drag.current;
        if (g?.next) {
            if (cancel) preview(g.original);
            else commit(g.next, g.original);
        }
        drag.current = null;
        mark(undefined);
        guide({});
    }
    return {
        size,
        ref,
        drag,
        zoom,
        setZoom,
        pan,
        setPan,
        hand,
        setHand,
        snap,
        setSnap,
        editing,
        edit,
        s,
        scale,
        w,
        h,
        menu,
        context,
        marquee,
        guides,
        chosen,
        free,
        box,
        handles,
        relative,
        zoomAt,
        start,
        move,
        finish,
    };
}
