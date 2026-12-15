import { Assets, History } from './LibraryViews';
import { Modal } from './ui';
import { Ellipsis } from 'lucide-react';
import { save, project } from './library';
import { rotated } from './Stock';
import { expand } from './geometry';
import { useEffect, useRef, useState } from 'react';
import {
    Undo2,
    Redo2,
    Type,
    Barcode,
    QrCode,
    Square,
    Circle,
    Minus,
    ImagePlus,
    Table2,
    Printer,
    Grid2X2,
    PenTool,
    Download,
    Plus,
    SlidersHorizontal,
    X,
    Save,
    Layers,
    FolderOpen,
} from 'lucide-react';
import { Link } from '@inertiajs/react';
import { type Design, item, outside, type Item } from './model';
import { type Project, imageData, download } from './library';
import { useDesign } from './useDesign';
import { Button, Brand, Theme } from './ui';
import { NewDesign, dimensions } from './Gallery';
import { Canvas } from './Canvas';
import { Inspector } from './Inspector';
import { SheetPanel } from './SheetPanel';
import { BatchPanel, Print, Paper, check, type Batch } from './Print';
import { variables, type Row } from './batch';
import { t, preference, remember } from './language';

type Props = {
    initial: Project;
    presets: Project[];
    create: (d: Design) => void;
    savePreset: (p: Project) => Promise<boolean>;
    dark: boolean;
    toggle: () => void;
};
export function Editor({ initial, presets, create, savePreset, dark, toggle }: Props) {
    const { checkpoint, d, commit, preview, status, flush, saveCopy, undo, stack } = useDesign(initial);
    const [ids, setIds] = useState<string[]>([]),
        [mode, modeSet] = useState('Design'),
        [modal, show] = useState(''),
        [panel, setPanel] = useState(false),
        [guide, guideSet] = useState(!preference('guide'));
    const [batch, setBatch] = useState<Batch>({ rows: [], fields: [] });
    const file = useRef<HTMLInputElement>(null),
        clipboard = useRef<Item[]>([]);
    const [example, present] = useState<Row>();
    const fields = example ?? variables(d, batch.rows[0] ?? {}, 0, 0);
    const issue =
        check(d, fields) || (d.elements.some((e) => !e.hidden && outside(e, d.sheet)) ? t('Clipping risk') : '');
    const selected = d.elements.filter((e) => ids.includes(e.id));
    function modeChange(m: string) {
        modeSet(m);
        setPanel(m === 'Sheet');
    }
    function add(items: Item[]) {
        if (items.length + d.elements.length > 100) {
            alert(t('Maximum 100 layers'));
            return;
        }
        if (!items.length) return;
        commit({ ...d, elements: [...d.elements, ...items] });
        select(items.map((x) => x.id));
    }
    function select(values: string[]) {
        setIds(expand(d.elements, values).concat(values.filter((id) => !d.elements.some((e) => e.id === id))));
    }
    function duplicate(items = selected) {
        const groups = new Map(items.map((e) => [e.group, crypto.randomUUID()]));
        add(
            items.map((e) => ({
                ...e,
                id: crypto.randomUUID(),
                group: e.group ? groups.get(e.group) : undefined,
                x: e.x + 1000,
                y: e.y + 1000,
                locked: false,
            })),
        );
    }
    function action(k: string) {
        if (k === 'Duplicate') return duplicate();
        if (k === 'Delete') return remove();
        if (k === 'Copy') {
            clipboard.current = selected;
            return;
        }
        if (k === 'Paste') return duplicate(clipboard.current);
        if (!selected.length) return;
        const rest = d.elements.filter((e) => !ids.includes(e.id));
        if (k === 'Forward' || k === 'Backward') {
            commit({ ...d, elements: k === 'Forward' ? [...rest, ...selected] : [...selected, ...rest] });
            return;
        }
        const group =
            selected[0].group && selected.every((e) => e.group === selected[0].group) ? undefined : crypto.randomUUID();
        commit({
            ...d,
            elements: d.elements.map((e) =>
                !ids.includes(e.id) ? e : k === 'Group' ? { ...e, group } : { ...e, locked: k === 'Lock' },
            ),
        });
    }
    function remove() {
        if (selected.length) {
            commit({ ...d, elements: d.elements.filter((e) => e.locked || !ids.includes(e.id)) });
            select([]);
        }
    }
    function insert(kind: Item['type'] | 'qr') {
        const e = item(kind === 'qr' ? 'code' : kind, d.sheet, t('Label'));
        if (kind === 'qr' && e.type === 'code') {
            e.format = 'qrcode';
            e.w = e.h = Math.min(e.w, e.h);
            e.x = Math.floor((d.sheet.sw - e.w) / 2);
        }
        add([e]);
    }
    useEffect(() => {
        function key(ev: KeyboardEvent) {
            if (modal || document.querySelector('dialog[open]')) return;
            const k = ev.key.toLowerCase(),
                cmd = ev.ctrlKey || ev.metaKey;
            if (cmd && k === 's') {
                if (ev.target instanceof HTMLElement && ev.target.matches('.board textarea,input[type=number]'))
                    ev.target.blur();
                ev.preventDefault();
                void flush();
                return;
            }
            if (cmd && k === 'p') {
                ev.preventDefault();
                modeChange('Print preview');
                return;
            }
            if (ev.target instanceof HTMLElement && ev.target.closest('input,textarea,select,[contenteditable]'))
                return;
            if (k === 'escape') {
                select([]);
                setPanel(false);
                return;
            }
            if (cmd && k === 'z') {
                ev.preventDefault();
                undo(ev.shiftKey);
                return;
            }
            if (mode !== 'Design') return;
            if (cmd && k === 'g' && selected.length > 1) {
                ev.preventDefault();
                action('Group');
                return;
            }
            if (cmd && ['c', 'v', 'a', 'd'].includes(k)) {
                ev.preventDefault();
                if (k === 'c') clipboard.current = selected;
                if (k === 'v') duplicate(clipboard.current);
                if (k === 'a') select(d.elements.filter((e) => !e.hidden).map((e) => e.id));
                if (k === 'd') duplicate();
            } else if (k === 'delete' || k === 'backspace') {
                ev.preventDefault();
                remove();
            } else if (k.startsWith('arrow') && selected.length) {
                ev.preventDefault();
                const n = ev.shiftKey ? 1000 : 100;
                commit({
                    ...d,
                    elements: d.elements.map((e) =>
                        e.locked || !ids.includes(e.id)
                            ? e
                            : {
                                  ...e,
                                  x: e.x + (k === 'arrowright' ? n : k === 'arrowleft' ? -n : 0),
                                  y: e.y + (k === 'arrowup' ? -n : k === 'arrowdown' ? n : 0),
                              },
                    ),
                });
            }
        }
        window.addEventListener('keydown', key);
        return () => window.removeEventListener('keydown', key);
    });
    const failed = !['Saved', 'Saving…'].includes(status);
    return (
        <div className="editor">
            <header>
                <Brand />
                <Link href="/" title={t('Projects')}>
                    <FolderOpen />
                </Link>
                <input
                    aria-label={t('Name')}
                    className="name"
                    value={d.name}
                    maxLength={120}
                    onChange={(ev) => commit({ ...d, name: ev.target.value })}
                    onBlur={() => {
                        if (!d.name.trim()) commit({ ...d, name: t('Untitled') });
                    }}
                />
                <button className="status" role="status" onClick={() => void flush()}>
                    <Save />
                    {t(status)}
                </button>
                <div className="row">
                    <Button label="Undo" icon={Undo2} small disabled={!stack.canUndo} run={() => undo()} />
                    <Button label="Redo" icon={Redo2} small disabled={!stack.canRedo} run={() => undo(true)} />
                    <Button label="More" icon={Ellipsis} small run={() => show('more')} />
                    <Button label="New design" icon={Plus} small run={() => show('new')} />
                    <Theme dark={dark} toggle={toggle} />
                    <Button label="Export project" icon={Download} small run={() => download(d)} />
                    <Button label="Print" icon={Printer} primary run={() => modeChange('Print preview')} />
                </div>
            </header>
            {failed && (
                <div role="alert">
                    {t(status)} <button onClick={() => void saveCopy()}>{t('Save a copy')}</button>
                    <button onClick={() => void flush()}>{t('Try again')}</button>
                    <button onClick={() => download(d)}>{t('Download')}</button>
                </div>
            )}
            <div className="workspace">
                <nav className="strip modes">
                    {(
                        [
                            ['Design', PenTool],
                            ['Sheet', Grid2X2],
                            ['Print preview', Printer],
                        ] as const
                    ).map(([m, Icon]) => (
                        <Button key={m} label={m} icon={Icon} active={m === mode} run={() => modeChange(m)} />
                    ))}
                </nav>
                {mode === 'Print preview' ? (
                    <Print
                        locate={(id, row) => {
                            present(row);
                            modeChange('Design');
                            select([id]);
                            setPanel(true);
                        }}
                        key={JSON.stringify(batch.fields) + batch.rows.length}
                        d={d}
                        batch={batch}
                        commit={commit}
                        openBatch={() => show('data')}
                    />
                ) : (
                    <>
                        {mode === 'Design' ? (
                            <>
                                <div className="strip tools">
                                    {(
                                        [
                                            ['text', 'Text', Type],
                                            ['image', 'Image', ImagePlus],
                                            ['code', 'Barcode', Barcode],
                                            ['qr', 'QR code', QrCode],
                                            ['box', 'Rectangle', Square],
                                            ['ellipse', 'Ellipse', Circle],
                                            ['line', 'Line', Minus],
                                        ] as const
                                    ).map(([kind, label, Icon]) => (
                                        <Button
                                            key={kind}
                                            label={label}
                                            icon={Icon}
                                            run={() => (kind === 'image' ? file.current?.click() : insert(kind))}
                                        />
                                    ))}
                                    <hr />
                                    <Button
                                        icon={Table2}
                                        label="Batch data"
                                        active={!!batch.rows.length}
                                        run={() => show('data')}
                                    />
                                </div>
                                <input
                                    hidden
                                    ref={file}
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    onChange={(ev) => {
                                        const f = ev.target.files?.[0];
                                        ev.target.value = '';
                                        if (f)
                                            void imageData(f)
                                                .then((asset) =>
                                                    add([
                                                        {
                                                            ...item('image', d.sheet),
                                                            type: 'image',
                                                            contain: true,
                                                            opacity: 1,
                                                            asset,
                                                        },
                                                    ]),
                                                )
                                                .catch(() =>
                                                    alert(t('Use PNG, JPEG or WebP up to 2 MiB and 4096 px.')),
                                                );
                                    }}
                                />
                                <Canvas
                                    action={action}
                                    d={d}
                                    fields={fields}
                                    ids={ids}
                                    select={select}
                                    commit={commit}
                                    preview={preview}
                                    inspect={() => setPanel(true)}
                                />
                            </>
                        ) : (
                            <div className="paperArea">
                                <div style={{ width: 'min(85%, ' + (d.sheet.w / d.sheet.h) * 71 + 'dvh)' }}>
                                    <Paper d={d} />
                                </div>
                            </div>
                        )}
                        <div className="mobileToggle strip">
                            <Button
                                icon={mode === 'Design' ? Layers : SlidersHorizontal}
                                label={mode === 'Design' ? 'Properties' : 'Sheet settings'}
                                run={() => setPanel(!panel)}
                            />
                        </div>
                        <aside className={panel ? 'opened' : ''}>
                            <div className="row">
                                <strong>{mode === 'Design' ? t('Properties') : dimensions(d)}</strong>
                                <button aria-label={t('Close')} className="mobileClose" onClick={() => setPanel(false)}>
                                    <X />
                                </button>
                            </div>
                            {mode === 'Design' ? (
                                <>
                                    <button className="mini" onClick={() => modeChange('Sheet')}>
                                        <div>
                                            <Paper d={d} />
                                        </div>
                                        <div>
                                            <strong>{dimensions(d)}</strong>
                                            <small>
                                                {d.sheet.cols} × {d.sheet.rows} · {d.sheet.cols * d.sheet.rows}{' '}
                                                {t('labels')}
                                            </small>
                                        </div>
                                        <SlidersHorizontal />
                                    </button>
                                    {example && (
                                        <button onClick={() => present(undefined)}>
                                            #{example.index} · {t('Reset')}
                                        </button>
                                    )}{' '}
                                    {issue && d.elements.length > 0 && <p role="alert">{issue}</p>}
                                    {guide && (
                                        <div className="guide">
                                            <button
                                                aria-label={t('Close')}
                                                onClick={() => {
                                                    guideSet(false);
                                                    remember('guide', '1');
                                                }}
                                            >
                                                <X />
                                            </button>
                                            {t(
                                                'Double-click text to edit. Drag to move. Choose Sheet to fit your stock.',
                                            )}{' '}
                                            <Link href="/help">{t('Help')}</Link>
                                        </div>
                                    )}
                                    <Inspector
                                        d={d}
                                        ids={ids}
                                        select={select}
                                        commit={commit}
                                        duplicate={() => duplicate()}
                                        remove={remove}
                                        fields={batch.fields}
                                    />
                                </>
                            ) : (
                                <SheetPanel
                                    s={d.sheet}
                                    change={(sheet, turn) => commit(turn ? rotated(d, sheet) : { ...d, sheet })}
                                    savePreset={savePreset}
                                />
                            )}
                        </aside>
                    </>
                )}
            </div>

            {modal === 'more' && (
                <Modal title="More" close={() => show('')}>
                    <div className="wrap">
                        <button className="active" onClick={() => show('assets')}>
                            {t('Assets')}
                        </button>
                        <button onClick={() => show('history')}>{t('History')}</button>
                        <button
                            onClick={() =>
                                void save(project({ ...d, template: true }))
                                    .then(() => show('saved'))
                                    .catch(() => alert(t('Save failed')))
                            }
                        >
                            {t('Save template')}
                        </button>
                        <button
                            onClick={() => {
                                const name = prompt(t('Assets'))?.trim().slice(0, 120);
                                if (name)
                                    void save({
                                        ...project({ ...d, name, elements: selected.length ? selected : d.elements }),
                                        asset: true,
                                    })
                                        .then(() => show('saved'))
                                        .catch(() => alert(t('Save failed')));
                            }}
                        >
                            {t('Save artwork')}
                        </button>
                        <Link href="/backup">{t('Backup')}</Link>
                    </div>
                    <h3>{t('Shortcuts')}</h3>
                    <p>{t('Space to pan · Shift to select or scale · Ctrl / ⌘ G to group')}</p>
                    <p>
                        {t(
                            'Pinch to zoom. Drag a box around layers to select them. Use the handles to resize and rotate.',
                        )}
                    </p>
                    <Link href="/help">{t('Help')}</Link>
                </Modal>
            )}
            {modal === 'saved' && (
                <Modal title="Saved" close={() => show('')}>
                    <button className="primary" onClick={() => show('')}>
                        {t('Close')}
                    </button>
                </Modal>
            )}
            {modal === 'assets' && (
                <Modal title="Assets" close={() => show('')}>
                    <Assets
                        insert={(asset) => {
                            const group = crypto.randomUUID();
                            const items = asset.elements.map((e) => ({
                                ...e,
                                x: Math.round(e.x + (d.sheet.sw - asset.sheet.sw) / 2),
                                y: Math.round(e.y + (d.sheet.sh - asset.sheet.sh) / 2),
                                id: crypto.randomUUID(),
                                group: asset.elements.length > 1 ? group : undefined,
                                locked: false,
                            }));
                            add(items);
                            show('');
                        }}
                    />
                </Modal>
            )}
            {modal === 'history' && (
                <History
                    id={initial.id}
                    create={create}
                    close={() => show('')}
                    checkpoint={checkpoint}
                    restore={(doc) => {
                        commit(doc);
                        select([]);
                    }}
                />
            )}
            {modal === 'new' && <NewDesign create={create} presets={presets} close={() => show('')} />}
            {modal === 'data' && (
                <BatchPanel
                    batch={batch}
                    close={() => show('')}
                    apply={(data) => {
                        present(undefined);
                        setBatch(data);
                        show('');
                    }}
                />
            )}
        </div>
    );
}
