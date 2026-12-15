import { thumbnail } from './records';
import { motifs } from './ornaments';
export function family(name: string) {
    return name === 'serif' ? 'serif' : name + ' Variable, Noto Sans JP, sans-serif';
}
let canvas: CanvasRenderingContext2D | undefined;
function measure(e: Extract<Item, { type: 'text' }>) {
    canvas ??= document.createElement('canvas').getContext('2d')!;
    canvas.font = e.weight + ' 100px ' + family(e.font);
    return canvas;
}
export function layoutText(e: Extract<Item, { type: 'text' }>, value: string) {
    const ctx = measure(e);
    function at(size: number) {
        const lines = linesFor({ ...e, size }, value);
        const pt = (size * 25400) / 72;
        const overflow =
            ((lines.length - 1) * e.leading + 1) * pt > e.h ||
            lines.some(
                (l) => (ctx.measureText(l).width * pt) / 100 + ((e.tracking ?? 0) * l.length * 25400) / 72 > e.w + 5,
            );
        return { lines, pt, overflow };
    }
    let best = at(e.size);
    if (!e.minSize || !best.overflow) return best;
    let low = Math.min(e.minSize, e.size),
        high = e.size;
    best = at(low);
    if (best.overflow) return best;
    for (let i = 0; i < 14; i++) {
        const mid = (low + high) / 2,
            trial = at(mid);
        if (trial.overflow) high = mid;
        else {
            low = mid;
            best = trial;
        }
    }
    return best;
}
export function linesFor(e: Extract<Item, { type: 'text' }>, value: string) {
    const lines = value.split('\n');
    if (!e.wrap) return lines;
    const ctx = measure(e);
    return lines.flatMap((line) => {
        const result: string[] = [];
        let current = '';
        for (const word of line.split(' ')) {
            const next = current ? current + ' ' + word : word;
            if (
                current &&
                (((ctx.measureText(next).width * e.size) / 100 + (e.tracking ?? 0) * next.length) * 25400) / 72 > e.w
            ) {
                result.push(current);
                current = word;
            } else current = next;
        }
        return [...result, current];
    });
}
import { memo, useEffect, useState } from 'react';
import { barcode } from './barcode';
import { substitute, variables, type Row } from './batch';
import type { Design, Item, Sheet } from './model';

export function radius(s: Sheet) {
    return s.shape === 'circle' ? '50%' : s.shape === 'round' ? '8% / 15%' : '0';
}
export function transform(e: Item) {
    return 'translate(' + e.x + ' ' + e.y + ') rotate(' + e.angle + ' ' + e.w / 2 + ' ' + e.h / 2 + ')';
}
function content(e: Item, fields: Row, cache?: Map<string, string>) {
    const value = 'value' in e ? substitute(e.value, fields) : '';
    if (e.type === 'text') {
        const { lines, pt } = e.minSize
            ? layoutText(e, value)
            : { lines: linesFor(e, value), pt: (e.size * 25400) / 72 };
        return (
            <text
                data-width={e.w}
                data-height={e.h}
                fontSize={pt}
                fontFamily={family(e.font)}
                letterSpacing={((e.tracking ?? 0) * 25400) / 72}
                textDecoration={e.decoration}
                fontWeight={e.weight}
                fill={e.color}
                textAnchor={e.align}
                style={{ whiteSpace: 'pre' }}
            >
                {lines.map((l, i) => (
                    <tspan
                        key={i}
                        x={e.align === 'start' ? 0 : e.align === 'end' ? e.w : e.w / 2}
                        y={e.h / 2 + (i - (lines.length - 1) / 2) * pt * e.leading + pt * 0.34}
                    >
                        {l}
                    </tspan>
                ))}
            </text>
        );
    }
    if (e.type === 'code' || e.type === 'image') {
        if (e.type === 'image' && e.crop && e.crop > 1)
            return (
                <svg width={e.w} height={e.h} overflow="hidden">
                    <image
                        href={thumbnail(String(e.asset))}
                        width={e.w * e.crop}
                        height={e.h * e.crop}
                        x={-e.w * (e.crop - 1) * (e.focusX ?? 0.5)}
                        y={-e.h * (e.crop - 1) * (e.focusY ?? 0.5)}
                        opacity={e.opacity}
                        preserveAspectRatio="xMidYMid slice"
                    />
                </svg>
            );
        const src = e.type === 'image' ? thumbnail(String(e.asset)) : barcode(e, value, cache);
        return src ? (
            <image
                href={src}
                width={e.w}
                height={e.h}
                opacity={e.type === 'image' ? e.opacity : 1}
                preserveAspectRatio={e.type === 'image' && !e.contain ? 'none' : 'xMidYMid meet'}
            />
        ) : (
            <rect width={e.w} height={e.h} fill="#fedada" />
        );
    }
    if (e.motif && Object.hasOwn(motifs, e.motif))
        return (
            <svg width={e.w} height={e.h} viewBox="0 0 100 100">
                <path
                    d={motifs[e.motif]}
                    stroke={e.stroke}
                    fill="none"
                    strokeWidth={Math.max(1, (e.width / Math.min(e.w, e.h)) * 100)}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
            </svg>
        );
    const w = Math.max(0, e.w - e.width),
        h = Math.max(0, e.h - e.width);
    return (
        <g fill={e.outline ? 'none' : e.fill} stroke={e.stroke} strokeWidth={e.width}>
            {e.type === 'ellipse' ? (
                <ellipse cx={e.w / 2} cy={e.h / 2} rx={w / 2} ry={h / 2} />
            ) : e.type === 'line' ? (
                <line x2={e.w} y1={e.h / 2} y2={e.h / 2} />
            ) : (
                <rect rx={e.corner} x={e.width / 2} y={e.width / 2} width={w} height={h} />
            )}
        </g>
    );
}
export const Artwork = memo(function Artwork({
    d,
    fields,
    cache,
}: {
    d: Design;
    fields?: Row;
    cache?: Map<string, string>;
}) {
    const [, refresh] = useState(0);
    useEffect(() => {
        if (!d.elements.some((e) => e.type === 'text' && e.minSize)) return;
        const ready = () => refresh((n) => n + 1);
        document.fonts.addEventListener('loadingdone', ready);
        return () => document.fonts.removeEventListener('loadingdone', ready);
    }, [d]);
    const s = d.sheet,
        row = fields ?? variables(d, {}, 0, 0);
    return (
        <svg
            className="art"
            preserveAspectRatio="none"
            style={{ borderRadius: radius(s) }}
            viewBox={'0 0 ' + s.sw + ' ' + s.sh}
            xmlns="http://www.w3.org/2000/svg"
        >
            {d.elements.map(
                (e) =>
                    !e.hidden && (
                        <g
                            data-layer={e.id}
                            key={e.id}
                            transform={transform(e)}
                            opacity={e.alpha}
                            style={e.shadow ? { filter: 'drop-shadow(350px 450px 350px #132a2444)' } : undefined}
                        >
                            {e.back && <rect width={e.w} height={e.h} rx={e.corner} fill={e.back} />}
                            {content(e, row, cache)}
                            {e.borderWidth && e.border ? (
                                <rect
                                    x={e.borderWidth / 2}
                                    y={e.borderWidth / 2}
                                    width={Math.max(0, e.w - e.borderWidth)}
                                    height={Math.max(0, e.h - e.borderWidth)}
                                    fill="none"
                                    stroke={e.border}
                                    strokeWidth={e.borderWidth}
                                    rx={e.corner}
                                />
                            ) : null}
                        </g>
                    ),
            )}
        </svg>
    );
});
