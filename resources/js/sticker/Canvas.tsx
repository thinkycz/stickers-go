import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { bounds, snapAxis, transformed } from './geometry';
import {
    Group,
    Ungroup,
    Copy,
    Trash2,
    Scan,
    Layers,
    Minus,
    Plus,
    Maximize,
    Magnet,
    Hand,
    MousePointer2,
} from 'lucide-react';
import { Artwork, transform } from './Artwork';
import { type Design, type Item, display, factor } from './model';
import { Button } from './ui';
import { t } from './language';
import { type Row } from './batch';

type Props = {
    d: Design;
    ids: string[];
    select: (ids: string[]) => void;
    commit: (next: Design, before: Design) => void;
    preview: (d: Design) => void;
    fields: Row;
    inspect: () => void;
    action: (command: string) => void;
};
type Point = { x: number; y: number };
type Drag = { mode: string; start: Point; original: Design; pan: Point; ids: string[]; target?: Item; next?: Design };
export function Canvas({ d, ids, select, commit, preview, fields, inspect, action }: Props) {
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
    const current = d.elements.find((e) => e.id === editing);
    const step =
        [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100, 500, 1000].find(
            (n) => n * factor(s.unit) * scale > 34,
        ) ?? 2000;
    function ruler(length: number, vertical = false) {
        return (
            <div className={vertical ? 'ruler vertical' : 'ruler'}>
                {Array.from({ length: Math.min(300, Math.ceil(display(length, s.unit) / step)) }, (_, i) => (
                    <span key={i} style={{ [vertical ? 'top' : 'left']: i * step * factor(s.unit) * scale }}>
                        {+(i * step).toFixed(2)}
                    </span>
                ))}
            </div>
        );
    }
    function magnify(n: number) {
        zoomAt(n, { x: 0, y: 0 });
    }
    return (
        <div
            className="canvas"
            ref={ref}
            style={{ cursor: hand ? 'grab' : 'default' }}
            onPointerDown={(e) => start(e, 'pan')}
            onPointerMove={move}
            onPointerUp={(e) => finish(e)}
            onPointerCancel={(e) => finish(e, true)}
            onWheel={(e) => zoomAt(zoom * Math.exp(-e.deltaY * 0.002), relative(e.clientX, e.clientY))}
            onContextMenu={(e) => {
                e.preventDefault();
                const p = relative(e.clientX, e.clientY);
                context({
                    x: Math.max(0, Math.min(size.w - 168, p.x + size.w / 2)),
                    y: Math.max(0, Math.min(size.h - 330, p.y + size.h / 2)),
                });
            }}
        >
            <div
                className="board"
                style={{
                    visibility: size.w && size.h ? 'visible' : 'hidden',
                    width: w,
                    height: h,
                    marginLeft: pan.x,
                    marginTop: pan.y,
                }}
            >
                {ruler(s.sw)}
                {ruler(s.sh, true)}
                <Artwork d={d} fields={fields} />
                <svg className="overlay" viewBox={'0 0 ' + s.sw + ' ' + s.sh}>
                    {d.elements.map(
                        (e) =>
                            !e.hidden &&
                            !e.locked && (
                                <g key={e.id} transform={transform(e)}>
                                    <rect
                                        className="hit"
                                        onContextMenu={() => {
                                            if (!ids.includes(e.id)) select([e.id]);
                                        }}
                                        width={e.w}
                                        height={e.h}
                                        fill="transparent"
                                        style={{ cursor: hand ? 'grab' : 'move' }}
                                        onPointerDown={(ev) => start(ev, 'move', e)}
                                        onDoubleClick={() => (e.type === 'text' ? edit(e.id) : inspect())}
                                    />
                                </g>
                            ),
                    )}
                    {handles.map(
                        (e) =>
                            !e.hidden &&
                            ids.includes(e.id) && (
                                <g
                                    key={e.id}
                                    transform={transform(e)}
                                    stroke="#159c83"
                                    strokeWidth={1.7 / scale}
                                    fill="white"
                                    pointerEvents="none"
                                >
                                    <rect width={e.w} height={e.h} fill="none" />
                                    {!e.locked && (
                                        <>
                                            <line x1={e.w / 2} x2={e.w / 2} y2={-26 / scale} />
                                            {['rotate', 'resize'].map((m, i) => (
                                                <circle
                                                    key={m}
                                                    cx={i ? e.w : e.w / 2}
                                                    cy={i ? e.h : -26 / scale}
                                                    r={7 / scale}
                                                    pointerEvents="all"
                                                    style={{ cursor: i ? 'nwse-resize' : 'grab' }}
                                                    onPointerDown={(ev) => start(ev, m, e)}
                                                />
                                            ))}
                                        </>
                                    )}
                                </g>
                            ),
                    )}
                    <g stroke="#0c9070" strokeWidth={1.5 / scale} pointerEvents="none">
                        {marquee && <rect {...marquee} fill="#009d7620" />}
                        {guides.x !== undefined && <line x1={guides.x} x2={guides.x} y2={s.sh} />}
                        {guides.y !== undefined && <line y1={guides.y} y2={guides.y} x2={s.sw} />}
                    </g>
                </svg>
                {current?.type === 'text' && (
                    <textarea
                        autoFocus
                        maxLength={10000}
                        aria-label={t('Text')}
                        style={{
                            position: 'absolute',
                            top: current.y * scale,
                            left: current.x * scale,
                            width: Math.max(125, current.w * scale),
                            height: Math.max(58, current.h * scale),
                        }}
                        defaultValue={current.value}
                        onKeyDown={(event) => {
                            if (event.key === 'Escape') {
                                event.currentTarget.value = current.value;
                                event.currentTarget.blur();
                            } else if (event.key === 'Enter' && !event.shiftKey) {
                                event.preventDefault();
                                event.currentTarget.blur();
                            }
                        }}
                        onPointerDown={(e) => e.stopPropagation()}
                        onBlur={(ev) => {
                            const value = ev.target.value.slice(0, 10000);
                            edit('');
                            if (value === current.value) return;
                            commit(
                                {
                                    ...d,
                                    elements: d.elements.map((e) => (e.id === editing ? { ...current, value } : e)),
                                },
                                d,
                            );
                        }}
                    />
                )}
            </div>
            {box && drag.current?.mode === 'move' ? (
                <div className="strip floating readout">
                    {[
                        'X ' + display(Math.round(box.x), s.unit),
                        'Y ' + display(Math.round(box.y), s.unit),
                        ...[guides.dx, guides.dy]
                            .filter((n) => n !== undefined)
                            .map((n) => '↔ ' + display(Math.round(n!), s.unit)),
                    ].join(' · ')}{' '}
                    {s.unit}
                </div>
            ) : (
                chosen.length > 0 && (
                    <div className="strip floating" onPointerDown={(e) => e.stopPropagation()}>
                        <Button icon={Layers} small label="Edit" run={inspect} />
                        {free.length > 1 && (
                            <Button
                                small
                                icon={free[0].group && free.every((x) => x.group === free[0].group) ? Ungroup : Group}
                                label={
                                    free[0].group && free.every((x) => x.group === free[0].group) ? 'Ungroup' : 'Group'
                                }
                                run={() => action('Group')}
                            />
                        )}
                        <Button small icon={Copy} label="Duplicate" run={() => action('Duplicate')} />
                        <Button
                            small
                            icon={Scan}
                            label="Zoom selection"
                            run={() => {
                                if (!box) return;
                                const next = Math.min(
                                    32,
                                    zoom *
                                        Math.min((size.w * 0.73) / (box.w * scale), (size.h * 0.55) / (box.h * scale)),
                                );
                                setZoom(next);
                                setPan({
                                    x: ((s.sw / 2 - box.x - box.w / 2) * scale * next) / zoom,
                                    y: ((s.sh / 2 - box.y - box.h / 2) * scale * next) / zoom,
                                });
                            }}
                        />
                        <Button small icon={Trash2} label="Delete" run={() => action('Delete')} />
                    </div>
                )
            )}
            {menu && (
                <div
                    className="strip context"
                    style={{ left: menu.x, top: menu.y }}
                    onPointerDown={(e) => e.stopPropagation()}
                >
                    {[
                        'Duplicate',
                        'Copy',
                        'Paste',
                        'Forward',
                        'Backward',
                        chosen.some((e) => e.locked) ? 'Unlock' : 'Lock',
                        'Delete',
                    ].map((k) => (
                        <button
                            key={k}
                            onClick={() => {
                                action(k);
                                context(undefined);
                            }}
                        >
                            {t(k)}
                        </button>
                    ))}
                </div>
            )}
            <div className="strip zoom" onPointerDown={(e) => e.stopPropagation()}>
                <Button small icon={MousePointer2} label="Select" active={!hand} run={() => setHand(false)} />
                <Button small icon={Hand} label="Pan" active={hand} run={() => setHand(true)} />
                <Button small icon={Magnet} label="Snap" active={snap} run={() => setSnap(!snap)} />
                <hr />
                <Button small icon={Minus} label="Zoom out" run={() => magnify(zoom / 1.2)} />
                <button
                    title={t('Actual size')}
                    onClick={() => {
                        setZoom((zoom * 96) / 25400 / scale);
                        setPan({ x: 0, y: 0 });
                    }}
                >
                    {Math.round(((scale * 25400) / 96) * 100)}%
                </button>
                <Button small icon={Plus} label="Zoom in" run={() => magnify(zoom * 1.2)} />
                <Button
                    small
                    icon={Maximize}
                    label="Fit"
                    run={() => {
                        setZoom(1);
                        setPan({ x: 0, y: 0 });
                    }}
                />
            </div>
        </div>
    );
}
