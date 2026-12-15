import { useState, useMemo, useEffect } from 'react';
import { configuration, type Configuration, type Page, usage } from './jobs';
import { type Design } from './model';
import { itemName } from './Inspector';
import { changed, database, profiles } from './records';
import { neutral, type Profile } from './Profiles';
import { NumberBox, Choice } from './ui';
import { t } from './language';
import { type Finding } from './preflight';

export function Configurations({
    value,
    apply,
}: {
    value: Omit<Configuration, 'name'>;
    apply: (v: Configuration, p: Profile) => void;
}) {
    const [rows, set] = useState<Configuration[]>([]),
        [name, choose] = useState(''),
        [error, fail] = useState('');
    const selected = rows.find((v) => v.name === name);
    async function manage(action: string) {
        fail('');
        try {
            if (action === 'Apply' && selected) {
                if (
                    selected.sheet.sw !== value.sheet.sw ||
                    selected.sheet.sh !== value.sheet.sh ||
                    selected.sheet.shape !== value.sheet.shape
                )
                    return fail('Label dimensions do not match');
                if (
                    selected.fields.some((k) => !value.fields.includes(k)) ||
                    (selected.column && !value.fields.includes(selected.column))
                )
                    return fail('Load matching spreadsheet columns');
                const p = selected.profile ? (await profiles()).find((p) => p.name === selected.profile) : neutral;
                if (!p) return fail('Printer profile missing');
                apply(selected, p);
                return;
            }
            const remove = action === 'Delete';
            if (remove && !confirm(t('Delete') + ' ' + name + '?')) return;
            const next = ['Rename', 'Duplicate', 'Save configuration'].includes(action)
                ? prompt(t('Configuration'), action === 'Rename' ? name : '')
                      ?.trim()
                      .slice(0, 80)
                : name;
            if (action && !next) return;
            const db = await database();
            try {
                if (action && next) {
                    const record = configuration.parse({
                        ...(['Rename', 'Duplicate', 'Delete'].includes(action) ? selected : value),
                        name: next,
                    });
                    const tx = db.transaction('jobs', 'readwrite');
                    try {
                        if (remove) await tx.store.delete(name);
                        else if (action === 'Update') await tx.store.put(record);
                        else {
                            await tx.store.add(record);
                            if (action === 'Rename') await tx.store.delete(name);
                        }
                        await tx.done;
                        changed();
                    } catch (err) {
                        await tx.done.catch(() => {});
                        throw err;
                    }
                    choose(remove ? '' : next);
                }
                set(await db.getAll('jobs'));
            } finally {
                db.close();
            }
        } catch {
            fail('Check settings and use a unique name');
        }
    }
    useEffect(() => {
        void manage('');
    }, []);
    return (
        <details>
            <summary>{t('Print configurations')}</summary>
            <Choice
                title="Configuration"
                options={{ '': '—', ...Object.fromEntries(rows.map((r) => [r.name, r.name])) }}
                value={name}
                set={(v) => {
                    choose(v);
                    fail('');
                }}
            />
            <div className="wrap">
                {['Save configuration', ...(selected ? ['Apply', 'Update', 'Rename', 'Duplicate', 'Delete'] : [])].map(
                    (a) => (
                        <button key={a} onClick={() => void manage(a)}>
                            {t(a)}
                        </button>
                    ),
                )}
            </div>
            {error && <p role="alert">{t(error)}</p>}
        </details>
    );
}
export function Calibration({
    profile,
    set,
    print,
}: {
    profile: Profile;
    set: (p: Profile) => void;
    print: () => void;
}) {
    const [length, measure] = useState(100),
        [x, right] = useState(0),
        [y, down] = useState(0);
    const scale = (profile.scale * 100) / length;
    return (
        <section>
            <p>1. {t('Print the reference at actual size')}</p>
            <button onClick={print}>{t('Print reference')}</button>
            <button
                onClick={() => {
                    set(neutral);
                    measure(100);
                    right(0);
                    down(0);
                }}
            >
                {t('Reset')}
            </button>
            <p>2. {t('Measure the line and offsets')}</p>
            <NumberBox title="Measured length (mm)" min={1} max={200} value={length} set={measure} />
            <div className="pair">
                <NumberBox title="Right error (mm)" value={x} set={right} />
                <NumberBox title="Down error (mm)" value={y} set={down} />
            </div>
            <button
                disabled={scale < 80 || scale > 120}
                onClick={() => {
                    set({ ...profile, scale: +scale.toFixed(4), dx: profile.dx - x, dy: profile.dy - y });
                    measure(100);
                    right(0);
                    down(0);
                }}
            >
                {t('Correct')} · {scale.toFixed(2)}%
            </button>
            <p>3. {t('Check registration before saving the printer profile')}</p>
            <button onClick={print}>{t('Verification print')}</button>
        </section>
    );
}
export function Summary({ d, pages }: { d: Design; pages: Page[] }) {
    const { labels, unused, skipped, percent } = usage(d.sheet, pages);
    return (
        <section className="usage">
            <strong>
                {t('Label')} × {labels} · {t('Sheet')} × {pages.length} · {percent}%
            </strong>
            <meter min={0} max={100} value={percent} aria-label={t('Utilization')} />
            <small>
                {t('Skipped')} {skipped} · {t('Unused')} {unused}
            </small>
        </section>
    );
}
export function Report({
    d,
    findings,
    jump,
}: {
    d: Design;
    findings: Finding[];
    jump: (f: Finding, edit: boolean) => void;
}) {
    const groups = useMemo(() => {
        const grouped = new Map<string, Finding[]>();
        for (const f of findings) {
            const key = f.id + ':' + f.message;
            if (!grouped.has(key)) grouped.set(key, []);
            grouped.get(key)!.push(f);
        }
        return [...grouped.values()].sort((a, b) => Number(b[0].block) - Number(a[0].block));
    }, [findings]);
    return (
        <>
            {groups.map((list) => (
                <Problems key={list[0].id + list[0].message} d={d} list={list} jump={jump} />
            ))}
        </>
    );
}
function Problems({ d, list, jump }: { d: Design; list: Finding[]; jump: (f: Finding, edit: boolean) => void }) {
    const [offset, page] = useState(0);
    const f = list[0],
        layer = d.elements.find((e) => e.id === f.id),
        start = offset >= list.length ? 0 : offset;
    return (
        <details>
            <summary>
                {t(f.block ? 'Blocked' : 'Warning')} · {t(f.message)} ({list.length}){' '}
                {layer && itemName(layer).slice(0, 32)}
            </summary>
            {list.slice(start, start + 20).map((r) => (
                <div className="finding" key={r.page + ':' + r.index}>
                    <button onClick={() => jump(r, false)}>
                        {r.source ? t('Row') + ' ' + r.source + ' · ' : ''}
                        {t('Page')} {r.page + 1} · #{r.index}
                    </button>
                    {layer && <button onClick={() => jump(r, true)}>{t('Edit')}</button>}
                </div>
            ))}
            {list.length > 20 && (
                <div className="row">
                    <button disabled={!start} onClick={() => page(start - 20)}>
                        {t('Previous')}
                    </button>
                    <button disabled={start + 20 >= list.length} onClick={() => page(start + 20)}>
                        {t('Next')}
                    </button>
                </div>
            )}
        </details>
    );
}
