import { Profiles, neutral } from './Profiles';
import { useReview } from './useReview';
import { valid } from './model';
import { useEffect, useState, useRef, useMemo, useId } from 'react';
import { flushSync } from 'react-dom';
import { ChevronLeft, ChevronRight, Printer } from 'lucide-react';
import { Artwork, radius } from './Artwork';
import { type Design, slot, outside } from './model';
import { paginate, parse, missingField, substitute, type Row } from './batch';
import { barcode } from './barcode';
import { t } from './language';
import { Choice, NumberBox, Modal, Button } from './ui';
import { itemName } from './Inspector';
export type Batch = { rows: Row[]; fields: string[] };
export function BatchPanel({ batch, apply, close }: { batch: Batch; apply: (b: Batch) => void; close: () => void }) {
    const [raw, setRaw] = useState(''),
        [data, set] = useState(batch),
        [error, fail] = useState(false);
    function read(value: string) {
        setRaw(value);
        try {
            set(parse(value));
            fail(false);
        } catch {
            fail(true);
            set({ rows: [], fields: [] });
        }
    }
    const [names, rename] = useState<string[] | null>(null);
    const fields = names ?? data.fields;
    const invalid =
        error ||
        fields.some((k) => !k.trim() || /[{}]/.test(k) || ['row', 'col', 'index', 'number'].includes(k)) ||
        new Set(fields).size !== fields.length;
    return (
        <Modal title="Batch data" close={close}>
            <p>{t('Paste a table with headers or open a CSV. Rows stay in memory only.')}</p>
            <input
                type="file"
                accept=".csv,.tsv,.txt"
                aria-label="CSV"
                onChange={(ev) => {
                    const f = ev.target.files?.[0];
                    if (f) {
                        rename(null);
                        void f
                            .text()
                            .then(read)
                            .catch(() => fail(true));
                    }
                }}
            />
            <textarea
                aria-label={t('Paste data')}
                placeholder={'sku,name,qty\n001,Sencha,2'}
                value={raw}
                onChange={(ev) => {
                    rename(null);
                    read(ev.target.value);
                }}
            />
            {invalid && <p role="alert">{t('Check headers, row lengths and the 5,000 row limit.')}</p>}
            <div className="scroll">
                <table>
                    <thead>
                        <tr>
                            {fields.map((k, i) => (
                                <th key={i}>
                                    <input
                                        aria-label={t('Column') + ' ' + (i + 1)}
                                        value={k}
                                        onChange={(ev) =>
                                            rename(fields.map((v, j) => (i === j ? ev.target.value.trim() : v)))
                                        }
                                    />
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {data.rows.slice(0, 5).map((r, i) => (
                            <tr key={i}>
                                {data.fields.map((k) => (
                                    <td key={k}>{r[k]}</td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <div className="row">
                <button onClick={() => apply({ rows: [], fields: [] })}>{t('Clear data')}</button>
                <button
                    className="primary"
                    disabled={invalid || !fields.length}
                    onClick={() =>
                        apply({
                            fields,
                            rows: data.rows.map((row) =>
                                Object.fromEntries(data.fields.map((k, i) => [fields[i], row[k]])),
                            ),
                        })
                    }
                >
                    {t('Use rows')} · {data.rows.length}
                </button>
            </div>
        </Modal>
    );
}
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
type Page = { pos: number; fields: Row }[];
export function check(d: Design, fields: Row, cache?: Map<string, string>) {
    const visible = d.elements.filter((e) => !e.hidden);
    if (!visible.length) return t('Empty design');
    for (const e of visible) {
        if ('value' in e && missingField(e.value, fields)) return t('Missing field') + ' · ' + itemName(e);
        if (e.type === 'code' && !barcode(e, substitute(e.value, fields), cache))
            return t('Invalid code') + ' · ' + itemName(e);
    }
    return '';
}
export function Paper({
    d,
    page,
    skip,
    skipped,
    scale = 100,
    highlight,
    dx = 0,
    dy = 0,
    cut = false,
    calibration = false,
    printing = false,
    cache,
}: {
    d: Design;
    page?: Page;
    skip?: (i: number) => void;
    skipped?: Set<number>;
    scale?: number;
    highlight?: string;
    dx?: number;
    dy?: number;
    cut?: boolean;
    calibration?: boolean;
    printing?: boolean;
    cache?: Map<string, string>;
}) {
    const s = d.sheet;
    const id = useId();
    const cells = new Map(page?.map((c) => [c.pos, c.fields]));
    return (
        <div
            className="paper"
            style={{
                aspectRatio: s.w / s.h,
                ...(printing ? { width: s.w / 1000 + 'mm', height: s.h / 1000 + 'mm' } : {}),
            }}
        >
            {!page && !calibration && (
                <svg width="0" height="0" aria-hidden="true">
                    <defs>
                        <g id={id}>
                            <Artwork d={d} />
                        </g>
                    </defs>
                </svg>
            )}
            {calibration && (
                <svg className="marks" viewBox={'0 0 ' + s.w + ' ' + s.h}>
                    <g
                        transform={'translate(' + dx * 1000 + ' ' + dy * 1000 + ') scale(' + scale / 100 + ')'}
                        stroke="black"
                        strokeWidth="160"
                    >
                        <path d="M10000 8000V12000M10000 10000H110000M110000 8000V12000" />
                        <text x="51000" y="8500" fontSize="2900">
                            100 mm
                        </text>
                    </g>
                </svg>
            )}
            {Array.from({ length: s.cols * s.rows }, (_, i) => {
                const { x, y } = slot(s, i),
                    fields = cells.get(i);
                if (printing && !fields && !calibration) return null;
                const style = {
                    left: (((x * scale) / 100 + dx * 1000) / s.w) * 100 + '%',
                    top: (((y * scale) / 100 + dy * 1000) / s.h) * 100 + '%',
                    width: (s.sw / s.w) * scale + '%',
                    height: (s.sh / s.h) * scale + '%',
                    borderRadius: radius(s),
                };
                return (
                    <div
                        key={i}
                        style={style}
                        className={'cell' + (cut || calibration ? ' cut' : '')}
                        data-slot={i}
                        data-problem={!printing && highlight && fields?.index === highlight ? true : undefined}
                    >
                        {calibration ? (
                            <b>+</b>
                        ) : !page ? (
                            <svg
                                className="art"
                                style={{ borderRadius: radius(s) }}
                                viewBox={'0 0 ' + s.sw + ' ' + s.sh}
                            >
                                <use href={'#' + id} />
                            </svg>
                        ) : fields ? (
                            <Artwork d={d} fields={fields} cache={cache} />
                        ) : null}
                        {skip && (
                            <button aria-label={t('Skip position') + ' ' + (i + 1)} onClick={() => skip(i)}>
                                {skipped?.has(i) ? '×' : ''}
                            </button>
                        )}
                    </div>
                );
            })}
        </div>
    );
}
export function Print({
    d,
    batch,
    commit,
    openBatch,
    locate,
}: {
    d: Design;
    batch: Batch;
    commit: (d: Design) => void;
    openBatch: () => void;
    locate: (id: string, row?: Row) => void;
}) {
    const s = d.sheet;
    const [quantity, qty] = useState(batch.rows.length ? 1 : s.cols * s.rows),
        [column, col] = useState(''),
        [copies, copy] = useState(1),
        [from, start] = useState(1),
        [to, end] = useState(0),
        [index, go] = useState(0);
    const [skip, omit] = useState(new Set<number>()),
        [profile, setProfile] = useState(neutral),
        [highlight, focus] = useState(''),
        [dpi, resolution] = useState(300),
        [transparent, clear] = useState(true),
        [progress, tick] = useState<number | null>(null),
        [record, pick] = useState(0),
        [cut, cuts] = useState(false),
        [calibration, calibrate] = useState(false),
        [busy, wait] = useState(false),
        [error, fail] = useState('');
    const { dx, dy, scale } = profile;
    const controller = useRef<AbortController | null>(null);
    useEffect(() => () => controller.current?.abort(), []);
    const area = useRef<HTMLDivElement>(null);
    const pages = useMemo(
        () => (calibration ? [[]] : job(d, batch, quantity, column, skip, from, to, copies)),
        [d, batch, quantity, column, skip, from, to, copies, calibration],
    );
    const current = Math.max(0, Math.min(index, pages.length - 1));
    const cache = useMemo(() => new Map<string, string>(), [pages]);
    const findings = useReview(d, pages, calibration);
    const issue =
        !valid(s) || !pages.length
            ? t('Check quantities, page range and limits (5,000 labels / 250 pages).')
            : findings === null
              ? t('Preparing…')
              : findings.find((f) => f.block)
                ? t(findings.find((f) => f.block)!.message)
                : '';
    async function output(format: 'pdf' | 'label' | 'sheet') {
        if (issue || !pages.length || progress !== null) return;
        const abort = new AbortController();
        controller.current = abort;
        fail('');
        tick(0);
        try {
            const { makeFile } = await import('./output');
            const selected =
                format === 'pdf'
                    ? pages
                    : format === 'label'
                      ? [[pages[current][record] ?? pages[current][0]]]
                      : [pages[current]];
            const file = await makeFile({
                ...profile,
                d,
                pages: selected,
                cut,
                format,
                dpi,
                transparent,
                progress: tick,
                signal: abort.signal,
            });
            if (abort.signal.aborted) return;
            const link = document.createElement('a');
            link.download = d.name + (format === 'pdf' ? '.pdf' : '.png');
            link.href = URL.createObjectURL(file);
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 30000);
        } catch (err) {
            if (!abort.signal.aborted) {
                console.error(err);
                fail('Export failed');
            }
        } finally {
            tick(null);
        }
    }
    const last = slot(s, s.cols * s.rows - 1);
    const clippedLayer = d.elements.find((e) => !e.hidden && outside(e, s));
    const overflow =
        (s.left * scale) / 100 + dx * 1000 < 0 ||
        (s.top * scale) / 100 + dy * 1000 < 0 ||
        ((last.x + s.sw) * scale) / 100 + dx * 1000 > s.w ||
        ((last.y + s.sh) * scale) / 100 + dy * 1000 > s.h ||
        (!calibration && !!clippedLayer);
    async function print() {
        if (issue || busy || progress !== null) return;
        fail('');
        flushSync(() => wait(true));
        try {
            const root = area.current!;
            await new Promise((resolve) => requestAnimationFrame(resolve));
            await document.fonts.ready;
            const sources = new Set(Array.from(root.querySelectorAll('image'), (n) => n.getAttribute('href')!));
            const queue = [...sources];
            await Promise.all(
                Array.from({ length: 8 }, async () => {
                    while (queue.length) {
                        const image = new Image();
                        image.src = queue.pop()!;
                        await image.decode();
                    }
                }),
            );
            const clipped = Array.from(root.querySelectorAll<SVGTextElement>('text')).some((n) => {
                const b = n.getBBox();
                return b.width > Number(n.dataset.width) + 5 || b.height > Number(n.dataset.height) + 5;
            });
            if ((clipped || overflow) && !confirm(t('Content may be clipped. Print anyway?'))) return;
            if (root.isConnected) window.print();
        } catch {
            fail('Could not prepare images.');
        } finally {
            wait(false);
        }
    }
    const props = { d, dx, dy, scale, cut, calibration, cache, highlight };
    return (
        <div className="printing">
            <div className="paperArea">
                <div
                    style={{
                        width: 'min(90%, ' + (s.w / s.h) * 68 + 'dvh)',
                        maxWidth: 'calc((100cqh - 48px) * ' + s.w / s.h + ')',
                    }}
                >
                    <Paper
                        {...props}
                        page={pages[current] ?? []}
                        skipped={skip}
                        skip={
                            !calibration && current === 0 && from === 1
                                ? (i) => {
                                      const next = new Set(skip);
                                      if (next.has(i)) next.delete(i);
                                      else if (next.size < s.rows * s.cols - 1) next.add(i);
                                      omit(next);
                                  }
                                : undefined
                        }
                    />
                </div>
                <div className="strip pager">
                    <Button small label="Previous" icon={ChevronLeft} disabled={!current} run={() => go(current - 1)} />
                    {current + 1} / {pages.length}
                    <Button
                        small
                        label="Next"
                        icon={ChevronRight}
                        disabled={current >= pages.length - 1}
                        run={() => go(current + 1)}
                    />
                </div>
            </div>
            <aside>
                <h3>{t('Print settings')}</h3>
                <button className="active" onClick={openBatch}>
                    {t('Batch data')} · {batch.rows.length}
                </button>
                <fieldset disabled={calibration || busy}>
                    {!!batch.fields.length && (
                        <Choice
                            title="Quantity column"
                            options={{ '': 'Manual', ...Object.fromEntries(batch.fields.map((k) => [k, k])) }}
                            value={column}
                            set={col}
                        />
                    )}
                    <div className="pair">
                        <NumberBox title="Quantity" integer value={quantity} set={qty} disabled={!!column} />
                        <NumberBox title="Copies" integer value={copies} set={copy} />
                        <NumberBox
                            title="Start number"
                            min={0}
                            max={999999999}
                            integer
                            value={d.start}
                            set={(v) => commit({ ...d, start: v })}
                        />
                        <NumberBox
                            title="Step"
                            min={1}
                            max={999999}
                            integer
                            value={d.step}
                            set={(v) => commit({ ...d, step: v })}
                        />
                        <NumberBox title="From page" integer value={from} set={start} />
                        <NumberBox title="To (0 = all)" integer value={to} set={end} />
                    </div>
                    <p>{t('Tap used positions on page one to skip them.')}</p>
                    <label>
                        <input type="checkbox" checked={cut} onChange={() => cuts(!cut)} />
                        {t('Cut lines')}
                    </label>
                </fieldset>
                <label>
                    <input type="checkbox" checked={calibration} onChange={() => calibrate(!calibration)} />
                    {t('Calibration sheet')}
                </label>
                <div className="pair">
                    <NumberBox title="X (mm)" value={dx} set={(dx) => setProfile({ ...profile, dx })} />
                    <NumberBox title="Y (mm)" value={dy} set={(dy) => setProfile({ ...profile, dy })} />
                </div>
                <Profiles value={profile} set={setProfile} />
                {calibration && (
                    <p>
                        {t(
                            'Print the 100 mm line. Set scale to 10000 divided by its measured length in mm. Then adjust X and Y and retest.',
                        )}
                    </p>
                )}
                {findings?.map((f) => (
                    <div key={f.id + f.message} className="finding">
                        <button
                            onClick={() => {
                                go(f.page);
                                focus(f.index);
                            }}
                        >
                            #{f.index} · {t(f.message)}
                        </button>
                        <button
                            onClick={() => locate(f.id, pages[f.page]?.find((c) => c.fields.index === f.index)?.fields)}
                        >
                            {t('Edit')}
                        </button>
                    </div>
                ))}
                <p>{t('Print at actual size, with margins and headers off.')}</p>
                {(issue || error || overflow) && (
                    <p role="alert">
                        {issue ||
                            t(error || 'Clipping risk') +
                                (!error && !calibration && clippedLayer ? ' · ' + itemName(clippedLayer) : '')}
                    </p>
                )}
                <Button
                    primary
                    label={busy ? 'Preparing…' : 'Print / PDF'}
                    icon={Printer}
                    disabled={busy || !!issue || progress !== null}
                    run={() => void print()}
                />
                {!calibration && (
                    <fieldset disabled={!!issue || busy || progress !== null}>
                        <button className="active" onClick={() => void output('pdf')}>
                            {t('Download PDF')}
                        </button>
                        <div className="pair">
                            <Choice
                                title="DPI"
                                options={{ 150: '150', 300: '300', 600: '600' }}
                                value={String(dpi)}
                                set={(v) => resolution(Number(v))}
                            />
                            <NumberBox
                                title="Label"
                                min={1}
                                integer
                                max={pages[current]?.length ?? 1}
                                value={record + 1}
                                set={(v) => pick(v - 1)}
                            />
                        </div>
                        <label>
                            <input type="checkbox" checked={transparent} onChange={() => clear(!transparent)} />
                            {t('Transparent')}
                        </label>
                        <div className="wrap">
                            <button onClick={() => void output('label')}>{t('Label')} PNG</button>
                            <button onClick={() => void output('sheet')}>{t('Sheet')} PNG</button>
                        </div>
                    </fieldset>
                )}
                {progress !== null && (
                    <div className="row">
                        <progress max={1} value={progress} />
                        <button onClick={() => controller.current?.abort()}>{t('Cancel')}</button>
                    </div>
                )}
            </aside>
            {busy && (
                <div className="output" ref={area}>
                    <style>{'@page {size:' + s.w / 1000 + 'mm ' + s.h / 1000 + 'mm;margin:0}'}</style>
                    {pages.map((p, i) => (
                        <Paper {...props} key={i} page={p} printing />
                    ))}
                </div>
            )}
        </div>
    );
}
