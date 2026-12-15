import { Reminder, useOrganization } from './Organization';
import { Assets, Trash, Backup, Storage } from './LibraryViews';
import { Images, Archive } from 'lucide-react';
import { TemplateShelf } from './TemplateShelf';
import { loadDesign } from './records';
import { useRef, useState } from 'react';
import { Link, router } from '@inertiajs/react';
import {
    Plus,
    FileUp,
    Copy,
    Star,
    Trash2,
    Pencil,
    Download,
    Search,
    ArrowUpRight,
    Grid2X2,
    FolderOpen,
    LayoutTemplate,
    CircleHelp,
    Monitor,
} from 'lucide-react';
import { Artwork } from './Artwork';
import { blank, clone, display, type Design } from './model';
import { type Project, project, download, importProject } from './library';
import { samples } from './templates';
import { t } from './language';
import { Brand, Button, Modal, Theme } from './ui';
const designs = samples();
export function dimensions(d: Design) {
    const s = d.sheet;
    return display(s.sw, s.unit) + ' × ' + display(s.sh, s.unit) + ' ' + s.unit;
}
type Create = (d: Design) => void;
export function Tile({ d, open }: { d: Design; open: () => void }) {
    return (
        <button className="tile" onClick={open}>
            <div className="preview">
                <div
                    style={{
                        aspectRatio: d.sheet.sw / d.sheet.sh,
                        width: Math.min(78, (39 * d.sheet.sw) / d.sheet.sh) + '%',
                    }}
                >
                    <Artwork d={d} />
                </div>
            </div>
            <strong>{d.name.split(' • ')[0] || d.name}</strong>
            <small>{dimensions(d)}</small>
        </button>
    );
}
export function NewDesign({ create, presets, close }: { create: Create; presets: Project[]; close: () => void }) {
    const input = useRef<HTMLInputElement>(null);
    const [error, setError] = useState(false);
    return (
        <Modal title="New design" close={close}>
            <div className="row">
                <Button label="Blank label" icon={Plus} primary run={() => create(blank(t('Untitled')))} />
                <Button label="Import project" icon={FileUp} run={() => input.current?.click()} />
                <input
                    ref={input}
                    hidden
                    type="file"
                    accept=".json"
                    onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f)
                            void importProject(f)
                                .then(create)
                                .catch(() => setError(true));
                    }}
                />
            </div>
            {error && <p role="alert">{t('Invalid project file')}</p>}
            <h3>{t('Sheet presets')}</h3>
            <div className="wrap">
                {[
                    ...designs.slice(0, 3).map((d) => ({ ...blank(dimensions(d)), sheet: d.sheet })),
                    ...presets.map((p) => p.design),
                ].map((d, i) => (
                    <button key={i} onClick={() => create(clone(d))}>
                        <Grid2X2 />
                        {d.name}
                    </button>
                ))}
            </div>
            <div className="row">
                <h3>{t('Templates')}</h3>
                <Link href="/templates">{t('All')} 42 →</Link>
            </div>
            <div className="cards">
                {designs.map((d) => (
                    <Tile key={d.name} d={d} open={() => create(clone(d))} />
                ))}
            </div>
        </Modal>
    );
}
export function Gallery({
    refresh,
    path,
    projects,
    create,
    change,
    dark,
    toggle,
}: {
    refresh: () => Promise<void>;
    path: string;
    projects: Project[];
    create: Create;
    change: (p: Project, remove?: boolean) => void;
    dark: boolean;
    toggle: () => void;
}) {
    const [adding, setAdding] = useState(false),
        [search, setSearch] = useState(''),
        [star, setStar] = useState(false);
    const presets = projects.filter((p) => p.preset && !p.deleted);
    const base = projects.filter(
        (p) =>
            !p.deleted &&
            !p.asset &&
            p.preset === (path === '/presets') &&
            (!star || p.design.favourite) &&
            p.design.name.toLowerCase().includes(search.toLowerCase()),
    );
    const { items, controls, meta } = useOrganization(projects, base, refresh);
    const home = path === '/',
        templates = path === '/templates';
    const info: Record<string, string[]> = {
        '/help': [
            'Help',
            'Choose a template or a blank label. Double-click text to edit. Shift-click to select several layers.',
            'Drag to move, use the corner to resize and the upper handle to rotate. Alt bypasses snapping.',
            'Ctrl / ⌘ + Z · Undo    ⇧ Z · Redo    D · Duplicate    S · Save',
            'Import CSV in Batch data. Insert fields into text or codes. Use {number} for numbering.',
            'Print at actual size, with margins and headers off. Test calibration on plain paper and check the last row.',
            'Export a project file before clearing browser storage.',
        ],
        '/privacy': [
            'Privacy',
            'Projects and images stay in this browser. Spreadsheet rows stay in memory until you leave the editor.',
            'Exported projects contain your artwork and images. Keep them private.',
        ],
        '/terms': [
            'Terms',
            'Use artwork you have permission to print. Verify measurements and scan codes before printing a batch.',
            'Export a project file before clearing browser storage.',
        ],
    };
    const article = info[path];
    return (
        <>
            <header>
                <Brand />
                <nav>
                    {(
                        [
                            ['/', 'Projects', FolderOpen],
                            ['/templates', 'Templates', LayoutTemplate],
                            ['/presets', 'Presets', Grid2X2],
                            ['/assets', 'Assets', Images],
                            ['/trash', 'Trash', Trash2],
                            ['/backup', 'Backup', Archive],
                            ['/help', 'Help', CircleHelp],
                        ] as const
                    ).map(([url, name, Icon]) => (
                        <Link
                            className={path === url ? 'active' : ''}
                            key={url}
                            href={url}
                            title={t(name)}
                            aria-label={t(name)}
                        >
                            <Icon />
                            <span>{t(name)}</span>
                        </Link>
                    ))}
                </nav>
                <div className="row">
                    <Theme dark={dark} toggle={toggle} />
                </div>
            </header>
            <main className="gallery">
                {path === '/assets' ? (
                    <>
                        <h1>{t('Assets')}</h1>
                        <Assets />
                    </>
                ) : path === '/trash' ? (
                    <Trash projects={projects} />
                ) : path === '/backup' ? (
                    <Backup refresh={refresh} />
                ) : article ? (
                    <article>
                        {article.map((line, i) => (i ? <p key={i}>{t(line)}</p> : <h1 key={i}>{t(line)}</h1>))}
                    </article>
                ) : (
                    <>
                        <div className="row heading">
                            <div>
                                <h1>{t(home ? 'Your projects' : templates ? 'Templates' : 'Sheet presets')}</h1>
                                <small>
                                    <Monitor />
                                    {t('Saved in this browser')}
                                </small>
                            </div>
                            <Button primary label="New design" icon={Plus} run={() => setAdding(true)} />
                        </div>
                        {home && !projects.some((p) => !p.preset && !p.deleted && !p.asset) && (
                            <button className="hero" onClick={() => create(clone(designs[0]))}>
                                <div>
                                    <small>01 / 42 &nbsp; · &nbsp; {t('Featured template')}</small>
                                    <h2>{t('Make it yours.')}</h2>
                                    <p>{t('Try the editor with a ready-to-print label.')}</p>
                                    <strong>
                                        {t('Edit example')} <ArrowUpRight />
                                    </strong>
                                </div>
                                <div className="stack">
                                    <Artwork d={designs[1]} />
                                    <Artwork d={designs[0]} />
                                </div>
                            </button>
                        )}
                        {!templates && (projects.length > 0 || !home) && (
                            <>
                                <div className="row search">
                                    <Search />
                                    <input
                                        placeholder={t('Search')}
                                        value={search}
                                        onChange={(e) => setSearch(e.target.value)}
                                    />
                                    <Button label="Favourites" active={star} run={() => setStar(!star)} icon={Star} />
                                </div>
                                {home && <Reminder projects={projects} />}
                                {controls}
                                {!items.length && (
                                    <p>{t(home ? 'No matching designs' : 'Save a preset from Sheet settings.')}</p>
                                )}
                                <div className="cards">
                                    {items.map((p) => (
                                        <section key={p.id}>
                                            {meta(p)}
                                            <Tile
                                                d={p.design}
                                                open={() => (p.preset ? create(clone(p.design)) : openProject(p.id))}
                                            />
                                            <div className="actions row">
                                                <Button
                                                    small
                                                    label="Favourite"
                                                    icon={Star}
                                                    active={p.design.favourite}
                                                    run={() =>
                                                        change({
                                                            ...p,
                                                            design: { ...p.design, favourite: !p.design.favourite },
                                                        })
                                                    }
                                                />
                                                <Button
                                                    small
                                                    label="Rename"
                                                    icon={Pencil}
                                                    run={() => {
                                                        const name = prompt(t('Rename'), p.design.name)
                                                            ?.trim()
                                                            .slice(0, 120);
                                                        if (name) change({ ...p, design: { ...p.design, name } });
                                                    }}
                                                />
                                                <Button
                                                    small
                                                    icon={Copy}
                                                    label="Duplicate"
                                                    run={() =>
                                                        p.preset
                                                            ? change(
                                                                  project(
                                                                      {
                                                                          ...p.design,
                                                                          name: p.design.name.slice(0, 115) + ' copy',
                                                                      },
                                                                      true,
                                                                  ),
                                                              )
                                                            : create({
                                                                  ...p.design,
                                                                  name: p.design.name.slice(0, 115) + ' copy',
                                                              })
                                                    }
                                                />
                                                <Button
                                                    small
                                                    label="Export project"
                                                    run={() =>
                                                        void loadDesign(p.design)
                                                            .then(download)
                                                            .catch(() => alert(t('Missing image')))
                                                    }
                                                    icon={Download}
                                                />
                                                <Button
                                                    small
                                                    label="Delete"
                                                    icon={Trash2}
                                                    run={() => {
                                                        if (confirm(t('Delete') + ' ' + p.design.name + '?'))
                                                            change(p, true);
                                                    }}
                                                />
                                            </div>
                                        </section>
                                    ))}
                                </div>
                            </>
                        )}
                        {templates && <TemplateShelf projects={projects.filter((p) => !p.deleted)} create={create} />}
                        {home && (
                            <>
                                {home && <h2>{t('Start from a template')}</h2>}
                                <div className="cards">
                                    {designs.slice(0, 3).map((d) => (
                                        <Tile key={d.name} d={d} open={() => create(clone(d))} />
                                    ))}
                                </div>
                            </>
                        )}
                    </>
                )}
                {home && <Storage />}
                <footer>
                    <Link href="/privacy">{t('Privacy')}</Link>
                    <Link href="/terms">{t('Terms')}</Link>
                </footer>
            </main>
            {adding && <NewDesign close={() => setAdding(false)} presets={presets} create={create} />}
        </>
    );
}
export function openProject(id: string) {
    router.visit('/studio/' + id);
}
