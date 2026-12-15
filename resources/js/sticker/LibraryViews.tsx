import { StorageDetails, ImageInventory } from './StorageDetails';
import { useEffect, useState } from 'react';
import { t } from './language';
import { type Project, imageData, project, save } from './library';
import { type Design, item, blank } from './model';
import { loadThumbnails, failure, type Checkpoint, versions, purge, loadDesign, list } from './records';
import { motifs } from './ornaments';
import { Artwork } from './Artwork';
import { Modal } from './ui';
import { type validateBackup } from './archive';

export function Storage() {
    const [usage, show] = useState<StorageEstimate>();
    useEffect(() => {
        void navigator.storage
            ?.estimate?.()
            .then(show)
            .catch(() => {});
    }, []);
    if (!usage?.quota) return null;
    const used = usage.usage ?? 0,
        ratio = used / usage.quota;
    return (
        <p role={ratio > 0.85 ? 'alert' : undefined}>
            {t('Storage')} · {(used / 1048576).toFixed(1)} / {Math.round(usage.quota / 1048576)} MB{' '}
            {ratio > 0.85 ? t('Back up now') : ''}
        </p>
    );
}
export function Backup({ refresh }: { refresh: () => Promise<void> }) {
    const [plan, show] = useState<Awaited<ReturnType<typeof validateBackup>>>(),
        [busy, wait] = useState(false),
        [message, notify] = useState('');
    async function task(fn: () => Promise<void>) {
        wait(true);
        notify('');
        try {
            await fn();
        } catch (err) {
            const { ArchiveError } = await import('./archive');
            notify(
                err instanceof ArchiveError
                    ? err.message
                    : failure(err) === 'Save failed'
                      ? 'Archive failed'
                      : failure(err),
            );
        } finally {
            wait(false);
        }
    }
    return (
        <article>
            <h1>{t('Backup')}</h1>
            <Storage />
            {!busy && <StorageDetails />}
            <p>{t('Includes designs, images, trash, checkpoints and profiles. Spreadsheet rows are excluded.')}</p>
            <fieldset disabled={busy}>
                <button
                    className="primary"
                    onClick={() =>
                        void task(async () => {
                            await (await import('./archive')).backup(notify);
                            notify('Saved');
                        })
                    }
                >
                    {t('Download library')}
                </button>
                <label>
                    {t('Restore library')}
                    <input
                        type="file"
                        accept=".zip"
                        onChange={(ev) => {
                            const f = ev.target.files?.[0];
                            ev.target.value = '';
                            show(undefined);
                            if (f) void task(async () => show(await (await import('./archive')).validateBackup(f)));
                        }}
                    />
                </label>
                {plan && (
                    <>
                        <p>
                            {t('Projects')} · {plan.projects} / {t('History')} · {plan.history} / {t('Images')} ·{' '}
                            {plan.assets} / {t('Print configurations')} · {plan.jobs} / {t('Printer profile')} ·{' '}
                            {plan.profiles}
                        </p>
                        <button
                            className="primary"
                            onClick={() =>
                                void task(async () => {
                                    await plan.restore();
                                    await refresh();
                                    show(undefined);
                                    notify('Restored');
                                })
                            }
                        >
                            {t('Restore as copies')}
                        </button>
                    </>
                )}
            </fieldset>
            {busy && <progress />}
            {message && <p role="status">{t(message)}</p>}
        </article>
    );
}
export function Trash({ projects }: { projects: Project[] }) {
    const [rows, set] = useState(projects.filter((p) => p.deleted));
    async function change(p: Project, destroy = false) {
        try {
            if (destroy) {
                if (!confirm(t('Delete forever') + '?')) return;
                await purge(p);
            } else await save({ ...p, deleted: undefined });
            set(rows.filter((x) => x !== p));
        } catch {
            alert(t('Save failed'));
        }
    }
    return (
        <>
            <h1>{t('Trash')}</h1>
            <p>{t('Deleted items are kept for 30 days.')}</p>
            <div className="cards">
                {rows.map((p) => (
                    <section key={p.id}>
                        <div className="preview">
                            <Artwork d={p.design} />
                        </div>
                        <b>{p.design.name}</b> · {new Date(p.deleted!).toLocaleDateString()}
                        <div className="wrap">
                            <button onClick={() => void change(p)}>{t('Restore')}</button>
                            <button onClick={() => void change(p, true)}>{t('Delete forever')}</button>
                        </div>
                    </section>
                ))}
            </div>
        </>
    );
}
export function Assets({ insert }: { insert?: (d: Design) => void }) {
    const [projects, set] = useState<Project[]>([]);
    const [search, find] = useState('');
    async function refresh() {
        set((await list()).filter((p) => p.asset && !p.deleted));
    }
    useEffect(() => {
        void refresh().catch(() => {});
    }, []);
    async function upload(f: File) {
        try {
            const d = blank(f.name.slice(0, 120)),
                e = item('image', d.sheet);
            if (e.type !== 'image') return;
            e.asset = await imageData(f);
            d.elements.push(e);
            await save({ ...project(d), asset: true });
            await refresh();
        } catch {
            alert(t('Use PNG, JPEG or WebP up to 2 MiB and 4096 px.'));
        }
    }
    return (
        <>
            <h3>{t('Components')}</h3>
            <input
                type="search"
                aria-label={t('Search')}
                placeholder={t('Search')}
                value={search}
                onChange={(ev) => find(ev.target.value)}
            />
            <input
                type="file"
                accept="image/png,image/webp,image/jpeg"
                onChange={(ev) => {
                    const f = ev.target.files?.[0];
                    if (f) void upload(f);
                    ev.target.value = '';
                }}
            />
            <div className="cards">
                {projects
                    .filter((p) => p.design.name.toLowerCase().includes(search.toLowerCase()))
                    .map((p) => (
                        <section key={p.id}>
                            <div className="preview">
                                <Artwork d={p.design} />
                            </div>
                            <strong>{p.design.name}</strong>
                            <div className="wrap">
                                {['Rename', 'Duplicate'].map((label) => (
                                    <button
                                        key={label}
                                        onClick={() => {
                                            const name = prompt(t(label), p.design.name)?.trim().slice(0, 120);
                                            if (name)
                                                void save({
                                                    ...p,
                                                    ...(label === 'Duplicate'
                                                        ? { id: crypto.randomUUID(), revision: 0 }
                                                        : {}),
                                                    design: { ...p.design, name },
                                                })
                                                    .then(refresh)
                                                    .catch(() => alert(t('Save failed')));
                                        }}
                                    >
                                        {t(label)}
                                    </button>
                                ))}
                            </div>
                            {insert ? (
                                <button
                                    onClick={() =>
                                        void loadDesign(p.design)
                                            .then(insert)
                                            .catch(() => alert(t('Missing image')))
                                    }
                                >
                                    {t('Insert')}
                                </button>
                            ) : (
                                <button
                                    onClick={() =>
                                        void save(p, true)
                                            .then(refresh)
                                            .catch(() => alert(t('Save failed')))
                                    }
                                >
                                    {t('Delete')}
                                </button>
                            )}
                        </section>
                    ))}
            </div>
            {!insert && <ImageInventory key={projects.map((p) => p.id + p.revision).join()} />}
            <h3>{t('Icons')}</h3>
            <div className="wrap">
                {Object.entries(motifs).map(([key, path]) => (
                    <button
                        key={key}
                        title={t(key)}
                        disabled={!insert}
                        onClick={() => {
                            const d = blank(key);
                            d.elements = [
                                {
                                    ...item('box', d.sheet),
                                    motif: key,
                                    w: 12000,
                                    h: 12000,
                                    width: 500,
                                } as Design['elements'][number],
                            ];
                            insert?.(d);
                        }}
                    >
                        <svg width="40" height="40" viewBox="0 0 100 100">
                            <path d={path} fill="none" stroke="currentColor" strokeWidth="5" />
                        </svg>
                    </button>
                ))}
            </div>
        </>
    );
}
export function History({
    current,
    id,
    checkpoint,
    restore,
    create,
    close,
}: {
    current: Design;
    id: string;
    checkpoint: (name: string) => Promise<boolean>;
    restore: (d: Design) => void;
    create: (d: Design) => void;
    close: () => void;
}) {
    const [rows, set] = useState<Checkpoint[]>([]);
    const [comparison, compare] = useState<Design>();
    useEffect(() => {
        void versions(id)
            .then(async (rows) => {
                await loadThumbnails(rows);
                set(rows);
            })
            .catch(() => {});
    }, [id]);
    async function apply(r: Checkpoint, copy = false) {
        try {
            const d = await loadDesign(r.design);
            if (copy) create(d);
            else if (await checkpoint(t('Before restore'))) {
                restore(d);
                close();
            }
        } catch {
            alert(t('Save failed'));
        }
    }
    return (
        <Modal title="History" close={close}>
            <button
                className="primary"
                onClick={async () => {
                    const name = prompt(t('Checkpoint'))?.trim().slice(0, 100);
                    if (name && (await checkpoint(name))) set(await versions(id));
                }}
            >
                {t('Checkpoint')}
            </button>
            {comparison && (
                <div className="comparison">
                    {[current, comparison].map((design, i) => (
                        <div key={i}>
                            <strong>
                                {t(i ? 'Checkpoint' : 'Current')} · {design.name}
                            </strong>
                            <div style={{ aspectRatio: design.sheet.sw / design.sheet.sh }}>
                                <Artwork d={design} />
                            </div>
                        </div>
                    ))}
                </div>
            )}
            {rows.map((r) => (
                <div key={r.id} className="stockRow row">
                    <div style={{ maxWidth: 100 }}>
                        <Artwork d={r.design} />
                    </div>
                    <div>
                        <b>{r.name || t('Automatic')}</b>
                        <small>{new Date(r.date).toLocaleString()}</small>
                    </div>
                    <button
                        onClick={() =>
                            void loadDesign(r.design)
                                .then(compare)
                                .catch(() => alert(t('Missing image')))
                        }
                    >
                        {t('Compare')}
                    </button>
                    <button onClick={() => void apply(r)}>{t('Restore')}</button>
                    <button onClick={() => void apply(r, true)}>{t('Save a copy')}</button>
                </div>
            ))}
        </Modal>
    );
}
