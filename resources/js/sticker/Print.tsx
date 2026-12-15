import { Summary, Configurations, Calibration, Report } from './Production';
import { Profiles, neutral } from './Profiles';
import { useReview } from './useReview';
import { valid } from './model';
import { useState, useMemo } from 'react';
import { useOutput } from './useOutput';
import { ChevronLeft, ChevronRight, Printer } from 'lucide-react';

import { type Design } from './model';
import { parse, missingField, substitute, type Row } from './batch';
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
import { job, fitsPaper } from './jobs';
export { job };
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
import { Paper } from './Paper';
export { Paper };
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
        [record, pick] = useState(0),
        [cut, cuts] = useState(false),
        [calibration, calibrate] = useState(false);
    const [safe, setSafe] = useState(0),
        [bleed, setBleed] = useState(0),
        [marks, setMarks] = useState(false),
        [plain, setPlain] = useState(false);
    const { dx, dy, scale } = profile;
    const padding = bleed + (marks ? 1800 : 0);
    const incompatible = padding > 0 && (s.shape !== 'rect' || !fitsPaper(s, padding, dx, dy, scale));

    const pages = useMemo(
        () => (calibration ? [[]] : job(d, batch, quantity, column, skip, from, to, copies)),
        [d, batch, quantity, column, skip, from, to, copies, calibration],
    );
    const current = Math.max(0, Math.min(index, pages.length - 1));
    const cache = useMemo(() => new Map<string, string>(), [pages]);
    const findings = useReview(d, pages, calibration, safe);
    const issue =
        !calibration && incompatible
            ? t('Increase margins and gaps or disable bleed and crop marks')
            : !calibration && safe * 2 >= Math.min(s.sw, s.sh)
              ? t('Reduce safe area')
              : !calibration && !d.elements.some((e) => !e.hidden)
                ? t('Empty design')
                : !valid(s) || !pages.length
                  ? t('Check quantities, page range and limits (5,000 labels / 250 pages).')
                  : findings === null
                    ? t('Preparing…')
                    : findings.find((f) => f.block)
                      ? t(findings.find((f) => f.block)!.message)
                      : '';
    const { area, print, output, controller, busy, progress, error, overflow, clippedLayer } = useOutput({
        d,
        profile,
        pages,
        issue,
        current,
        record,
        cut,
        bleed,
        marks,
        dpi,
        transparent,
        calibration,
        findings,
    });
    const props = {
        d,
        dx,
        dy,
        scale,
        cut,
        calibration,
        cache,
        highlight,
        safe: calibration ? 0 : safe,
        bleed: calibration || incompatible ? 0 : bleed,
        marks: !calibration && !incompatible && marks,
    };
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
                {!calibration && (
                    <>
                        <Summary d={d} pages={pages} />
                        <Configurations
                            value={{
                                sheet: s,
                                quantity,
                                column,
                                copies,
                                from,
                                to,
                                skip: [...skip],
                                profile: profile.name,
                                fields: batch.fields,
                                cut,
                                safe,
                                bleed,
                                marks,
                                dpi: dpi as 150 | 300 | 600,
                                transparent,
                            }}
                            apply={(v, p) => {
                                commit({ ...d, sheet: v.sheet });
                                qty(v.quantity);
                                col(v.column);
                                copy(v.copies);
                                start(v.from);
                                end(v.to);
                                omit(new Set(v.skip));
                                setProfile(p);
                                cuts(v.cut);
                                setSafe(v.safe);
                                setBleed(v.bleed);
                                setMarks(v.marks);
                                setPlain(!!v.bleed || v.marks);
                                resolution(v.dpi);
                                clear(v.transparent);
                                go(0);
                            }}
                        />
                        <details>
                            <summary>{t('Production guides')}</summary>
                            <NumberBox
                                title="Safe area (mm)"
                                unit="mm"
                                min={0}
                                max={50000}
                                value={safe}
                                set={setSafe}
                            />
                            <label>
                                <input
                                    type="checkbox"
                                    checked={plain}
                                    onChange={(ev) => {
                                        setPlain(ev.target.checked);
                                        setBleed(0);
                                        setMarks(false);
                                    }}
                                />
                                {t('Plain paper')}
                            </label>
                            {plain && (
                                <>
                                    <NumberBox
                                        title="Bleed (mm)"
                                        unit="mm"
                                        min={0}
                                        max={50000}
                                        value={bleed}
                                        set={setBleed}
                                    />
                                    <label>
                                        <input
                                            type="checkbox"
                                            checked={marks}
                                            onChange={(ev) => setMarks(ev.target.checked)}
                                        />
                                        {t('Crop marks')}
                                    </label>
                                    <p>{t('Bleed enlarges artwork on rectangular labels.')}</p>
                                </>
                            )}
                        </details>
                    </>
                )}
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
                {calibration && <Calibration profile={profile} set={setProfile} print={() => void print()} />}
                {findings && (
                    <Report
                        d={d}
                        findings={findings}
                        jump={(f, edit) => {
                            if (edit) locate(f.id, pages[f.page]?.find((c) => c.fields.index === f.index)?.fields);
                            else {
                                go(f.page);
                                focus(f.index);
                            }
                        }}
                    />
                )}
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
