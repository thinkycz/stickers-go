import { Assets, History } from './LibraryViews';
import { Modal } from './ui';
import { Ellipsis } from 'lucide-react';
import { save, project } from './library';
import { rotated } from './Stock';
import { useCommands, Palette, type Command } from './commands';
import { useRef, useState } from 'react';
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
import { type Design, item, outside } from './model';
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
    initialError?: string;
    presets: Project[];
    create: (d: Design) => void;
    savePreset: (p: Project) => Promise<boolean>;
    dark: boolean;
    toggle: () => void;
};
export function Editor({ initial, initialError, presets, create, savePreset, dark, toggle }: Props) {
    const { checkpoint, d, commit, preview, status, flush, saveCopy, undo, stack } = useDesign(initial, initialError);
    const [ids, setIds] = useState<string[]>([]),
        [mode, modeSet] = useState('Design'),
        [modal, show] = useState(''),
        [panel, setPanel] = useState(false),
        [guide, guideSet] = useState(!preference('guide'));
    const [batch, setBatch] = useState<Batch>({ rows: [], fields: [] });
    const file = useRef<HTMLInputElement>(null),
        zoomCommand = useRef<((s: string) => void) | null>(null);
    const [example, present] = useState<Row>();
    const fields = example ?? variables(d, batch.rows[0] ?? {}, 0, 0);
    const issue =
        check(d, fields) || (d.elements.some((e) => !e.hidden && outside(e, d.sheet)) ? t('Clipping risk') : '');
    const selected = d.elements.filter((e) => ids.includes(e.id));
    function modeChange(m: string) {
        modeSet(m);
        setPanel(m === 'Sheet');
    }
    const { add, select, duplicate, remove, insert, action, canPaste } = useCommands({
        d,
        ids,
        setIds,
        commit,
        mode,
        modeChange,
        modal,
        show,
        setPanel,
        undo,
        flush,
    });
    const noSelection = !selected.length || mode !== 'Design';
    const commands: Command[] = [
        ...(
            [
                ['text', 'Text'],
                ['qr', 'QR code'],
                ['code', 'Barcode'],
                ['box', 'Rectangle'],
                ['line', 'Line'],
                ['ellipse', 'Ellipse'],
            ] as const
        ).map(([kind, label]): Command => [
            label,
            () => insert(kind),
            '',
            mode !== 'Design' || d.elements.length >= 100,
        ]),
        ['Image', () => file.current?.click(), '', mode !== 'Design' || d.elements.length >= 100],
        ['Undo', () => undo(), '⌘/Ctrl Z', !stack.canUndo],
        ['Redo', () => undo(true), '⇧ ⌘/Ctrl Z', !stack.canRedo],
        ['Copy', () => action('Copy'), '⌘/Ctrl C', noSelection],
        ['Paste', () => action('Paste'), '⌘/Ctrl V', !canPaste || mode !== 'Design'],
        [
            'Select all',
            () => select(d.elements.filter((e) => !e.hidden).map((e) => e.id)),
            '⌘/Ctrl A',
            mode !== 'Design',
        ],
        ['Duplicate', () => duplicate(), '⌘/Ctrl D', noSelection || selected.length + d.elements.length > 100],
        ['Delete', remove, '⌫', noSelection || selected.every((e) => e.locked)],
        ...['Group', 'Forward', 'Backward'].map((label): Command => [
            label,
            () => action(label),
            label === 'Group' ? '⌘/Ctrl G' : '',
            noSelection || selected.some((e) => e.locked) || (label === 'Group' && selected.length < 2),
        ]),
        ...['Fit', 'Actual size', 'Zoom to selection'].map((label): Command => [
            label,
            () => zoomCommand.current?.(label),
            '',
            mode !== 'Design' || (label === 'Zoom to selection' && noSelection),
        ]),
        ['Save', () => void flush(), '⌘/Ctrl S'],
        ['Export project', () => download(d)],
        ['History', () => show('history')],
        [
            'Checkpoint',
            () => {
                const name = prompt(t('Checkpoint'))?.trim().slice(0, 100);
                if (name) void checkpoint(name);
            },
        ],
        ['Assets', () => show('assets'), '', mode !== 'Design'],
        ['Batch data', () => show('data')],
        ['Design', () => modeChange('Design')],
        ['Sheet', () => modeChange('Sheet')],
        ['Print preview', () => modeChange('Print preview'), '⌘/Ctrl P'],
        ['Commands', () => show('commands'), '⌘/Ctrl K'],
        ['Move', () => {}, '↑ ↓ ← → · ⇧', true],
        ['Pan', () => {}, 'Space', true],
    ];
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
                <div role="alert" className="wrap">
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
                                    zoomCommand={zoomCommand}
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
                                <div
                                    style={
                                        {
                                            width: 'min(85%, ' + (d.sheet.w / d.sheet.h) * 71 + 'dvh)',
                                            '--ratio': d.sheet.w / d.sheet.h,
                                        } as React.CSSProperties
                                    }
                                >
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

            {modal === 'commands' && <Palette commands={commands} close={() => show('')} />}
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
                    <button onClick={() => show('commands')}>{t('Commands')} · ⌘/Ctrl K</button>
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
                    current={d}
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
