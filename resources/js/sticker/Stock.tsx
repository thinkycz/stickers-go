import { useState } from 'react';
import { Star } from 'lucide-react';
import { blank, maximum, slot, valid, free, type Sheet, type Design } from './model';
import { Modal, Button } from './ui';
import { preference, remember, t } from './language';

const a4 = blank('A4').sheet;
function layout(sw: number, sh: number, cols: number, rows: number, gx = 0, gy = gx, shape: Sheet['shape'] = 'rect') {
    const left = (210000 - cols * sw - (cols - 1) * gx) / 2,
        top = (297000 - rows * sh - (rows - 1) * gy) / 2;
    return { ...a4, sw, sh, cols, rows, gx, gy, left, right: left, top, bottom: top, shape };
}
const herma = (id: number, sheet: Sheet) => ({
    name: 'HERMA ' + id,
    sheet,
    source: 'https://shop.etikett.herma.de/produktdetails/' + id + '/',
});
export const stocks = [
    {
        name: 'Avery Zweckform 3478',
        sheet: layout(210000, 297000, 1, 1),
        source: 'https://www.avery-zweckform.com/produkt/universal-etiketten-3478',
    },
    herma(8422, layout(210000, 297000, 1, 1)),
    herma(8403, layout(210000, 99000, 1, 3)),
    herma(8415, layout(70000, 50800, 3, 5)),
    herma(8424, layout(70000, 37125, 3, 8)),
    herma(8456, layout(52500, 21200, 4, 14)),
    ...[
        [105, 148.5, 2, 2],
        [105, 99, 2, 3],
        [105, 74.25, 2, 4],
        [105, 57, 2, 5],
        [105, 48, 2, 6],
        [105, 42.4, 2, 7],
        [210, 148.5, 1, 2],
        [210, 74.25, 1, 4],
        [70, 99, 3, 3],
        [70, 67.7, 3, 4],
        [70, 50, 3, 5],
        [70, 42.4, 3, 7],
        [70, 36, 3, 8],
        [70, 29.7, 3, 10],
        [52.5, 29.7, 4, 10],
        [52.5, 14.85, 4, 20],
        [35, 21, 6, 14],
        [97, 67.7, 2, 4, 3],
        [99.1, 38.1, 2, 7, 2.5],
        [63.5, 38.1, 3, 7, 2.5],
        [63.5, 33.9, 3, 8, 2.5],
        [38.1, 21.2, 5, 13, 2.5],
        [60, 30, 3, 8, 5, 5],
        [90, 40, 2, 6, 5, 5],
        [50, 25, 4, 10, 2, 2],
        [85, 55, 2, 5, 5, 2],
        [100, 50, 2, 5, 3, 3],
        [64, 64, 3, 4, 4, 4],
        [44, 44, 4, 6, 4, 4],
        [40, 40, 4, 6, 5, 5],
        [35, 35, 5, 7, 4, 4],
        [30, 30, 6, 8, 3, 3],
        [25, 25, 7, 10, 3, 3],
    ].map(([w, h, c, r, x = 0, y = 0], i) => ({
        name: 'A4 · ' + String(i + 1).padStart(2, '0'),
        sheet: layout(w * 1000, h * 1000, c, r, x * 1000, y * 1000, w === h ? 'circle' : 'rect'),
        source: '',
    })),
];
export function arrangements(s: Sheet) {
    return [false, true]
        .flatMap((landscape) =>
            [false, true].map((turn) => {
                const next = {
                    ...s,
                    w: landscape ? s.h : s.w,
                    h: landscape ? s.w : s.h,
                    sw: turn ? s.sh : s.sw,
                    sh: turn ? s.sw : s.sh,
                    mode: 'fixed' as const,
                };
                maximum(next);
                if (next.cols * next.rows > 500 || Math.max(next.cols, next.rows) > 100) {
                    let best = 0;
                    for (let c = 1; c <= Math.min(100, next.cols); c++) {
                        const r = Math.min(next.rows, 100, Math.floor(500 / c));
                        if (c * r > best) best = c * r;
                    }
                    for (let c = 1; c <= Math.min(100, next.cols); c++)
                        if (best % c === 0 && best / c <= Math.min(100, next.rows)) {
                            next.cols = c;
                            next.rows = best / c;
                            break;
                        }
                }
                return {
                    sheet: next,
                    turn,
                    name: t(next.w > next.h ? 'Landscape' : 'Portrait') + (turn ? ' · 90°' : ''),
                    source: '',
                };
            }),
        )
        .filter((o) => valid(o.sheet))
        .sort((a, b) => b.sheet.cols * b.sheet.rows - a.sheet.cols * a.sheet.rows);
}
export function rotated(d: Design, sheet: Sheet): Design {
    return {
        ...d,
        sheet,
        elements: d.elements.map((e) => ({
            ...e,
            x: Math.round(d.sheet.sh - e.y - e.h / 2 - e.w / 2),
            y: Math.round(e.x + e.w / 2 - e.h / 2),
            angle: (e.angle + 90) % 360,
        })),
    };
}
export function Stock({
    sheet,
    apply,
    close,
    optimize = false,
}: {
    sheet: Sheet;
    apply: (s: Sheet, turn: boolean) => void;
    close: () => void;
    optimize?: boolean;
}) {
    const [query, search] = useState(''),
        [likes, like] = useState(preference('stock')?.split('|') ?? []);
    const choices = optimize
        ? arrangements(sheet)
        : [...stocks].sort((a, b) => Number(likes.includes(b.name)) - Number(likes.includes(a.name)));
    return (
        <Modal title={optimize ? 'Optimize plain paper' : 'A4 catalog'} close={close}>
            {optimize ? (
                <p>{t('Plain paper only. Choose a layout to apply it.')}</p>
            ) : (
                <>
                    <input
                        aria-label={t('Search')}
                        placeholder={t('Search')}
                        value={query}
                        onChange={(ev) => search(ev.target.value)}
                    />
                    <p>{t('Unbranded layouts are centered cutting grids. Check your stock before printing.')}</p>
                </>
            )}
            {choices.map((o) => {
                const s = o.sheet,
                    n = s.rows * s.cols;
                const info = [o.name, s.sw / 1000, s.sh / 1000, n, t(s.shape === 'circle' ? 'Circle' : 'Rectangle')]
                    .join(' ')
                    .toLowerCase();
                if (
                    !query
                        .toLowerCase()
                        .replaceAll(',', '.')
                        .split(/[ ×]+|(?<=\d)x(?=\d)/)
                        .every((v) => info.includes(v))
                )
                    return null;
                return (
                    <section className="stockRow row" key={o.name}>
                        <svg viewBox={'0 0 ' + s.w + ' ' + s.h} width="62">
                            <rect width={s.w} height={s.h} fill="white" />
                            {Array.from({ length: n }, (_, i) => (
                                <rect
                                    key={i}
                                    {...slot(s, i)}
                                    width={s.sw}
                                    height={s.sh}
                                    rx={s.shape === 'circle' ? s.sw / 2 : 0}
                                    fill="#deeee6"
                                    stroke="#126c59"
                                    strokeWidth="1700"
                                />
                            ))}
                        </svg>
                        <div>
                            <b>
                                {o.name} · {n} × {s.sw / 1000} × {s.sh / 1000} mm
                            </b>
                            <small>
                                ↔ {s.left / 1000} / {s.right / 1000} · ↕ {s.top / 1000} / {s.bottom / 1000} mm
                            </small>
                            <small>
                                {t('Pitch')} {(s.sw + s.gx) / 1000} × {(s.sh + s.gy) / 1000} mm
                            </small>
                            {optimize && (
                                <small>
                                    {Math.round(
                                        ((n * s.sw * s.sh) / (s.w * s.h)) *
                                            100 *
                                            (s.shape === 'circle' ? Math.PI / 4 : 1),
                                    )}
                                    % · {t('Unused')}{' '}
                                    {free(s)
                                        .map((v) => v / 1000)
                                        .join(' × ')}{' '}
                                    mm
                                </small>
                            )}
                            {o.source && (
                                <a href={o.source} target="_blank" rel="noreferrer">
                                    {t('Source')} ↗
                                </a>
                            )}
                        </div>
                        {!optimize && (
                            <Button
                                small
                                icon={Star}
                                label="Favourite"
                                active={likes.includes(o.name)}
                                run={() => {
                                    const next = likes.includes(o.name)
                                        ? likes.filter((v) => v !== o.name)
                                        : [o.name, ...likes];
                                    like(next);
                                    remember('stock', next.join('|'));
                                }}
                            />
                        )}
                        <button
                            className="active"
                            onClick={() => {
                                apply({ ...s }, 'turn' in o && !!o.turn);
                                close();
                            }}
                        >
                            {t('Apply')}
                        </button>
                    </section>
                );
            })}
        </Modal>
    );
}
