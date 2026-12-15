import { bounds } from './geometry';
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
import { display, factor } from './model';
import { Button } from './ui';
import { t } from './language';

import { useGestures, type CanvasProps } from './useGestures';
import { useImperativeHandle } from 'react';
export function Canvas(props: CanvasProps) {
    const { d, select, commit, fields, inspect, action, zoomCommand, ids } = props;
    const {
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
    } = useGestures(props);
    function frame(label: string) {
        if (label === 'Zoom to selection' && chosen.length) {
            const b = bounds(chosen);
            const next = Math.min(32, Math.max(0.08, zoom * Math.min(w / b.w, h / b.h)));
            setZoom(next);
            setPan({
                x: ((s.sw / 2 - b.x - b.w / 2) * scale * next) / zoom,
                y: ((s.sh / 2 - b.y - b.h / 2) * scale * next) / zoom,
            });
        } else {
            setZoom(label === 'Fit' ? 1 : (zoom * 96) / 25400 / scale);
            setPan({ x: 0, y: 0 });
        }
    }
    useImperativeHandle(zoomCommand, () => frame);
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
                                                    r={(window.matchMedia('(pointer:coarse)').matches ? 11 : 7) / scale}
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
                        '→ ' + display(Math.round(s.sw - box.x - box.w), s.unit),
                        '↓ ' + display(Math.round(s.sh - box.y - box.h), s.unit),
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
                        <Button small icon={Scan} label="Zoom to selection" run={() => frame('Zoom to selection')} />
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
                        frame('Actual size');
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
                        frame('Fit');
                    }}
                />
            </div>
        </div>
    );
}
