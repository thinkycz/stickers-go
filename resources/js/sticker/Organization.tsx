import { useState } from 'react';
import { Link } from '@inertiajs/react';
import { type Project } from './library';
import { changed, Conflict, database, failure } from './records';
import { preference, remember, t } from './language';
import { Choice } from './ui';

const week = 7 * 86400000;
export function Reminder({ projects }: { projects: Project[] }) {
    const [hidden, hide] = useState(false);
    const last = Number(preference('lastBackup')),
        snooze = Number(preference('snooze'));
    const since = Math.min(
        Number(preference('dirtySince')) || Infinity,
        ...projects.filter((p) => p.updated > last).map((p) => p.updated),
    );
    if (hidden || Date.now() - Math.max(since, snooze) < week) return null;
    return (
        <div className="wrap reminder">
            <Link href="/backup">{t('Back up now')}</Link>
            <button
                onClick={() => {
                    remember('snooze', String(Date.now()));
                    hide(true);
                }}
            >
                {t('Remind me later')}
            </button>
        </div>
    );
}

export function useOrganization(projects: Project[], base: Project[], refresh: () => Promise<void>) {
    const [active, open] = useState(false),
        [folder, path] = useState(''),
        [tag, filter] = useState(''),
        [kind, type] = useState(''),
        [date, since] = useState(''),
        [order, sort] = useState('Modified'),
        [ids, mark] = useState<string[]>([]),
        [busy, wait] = useState(false);
    const folders = new Set<string>(),
        tags = new Set<string>();
    for (const p of projects) {
        const parts = p.folder?.split('/') ?? [];
        parts.forEach((_, i) => folders.add(parts.slice(0, i + 1).join('/')));
        p.tags?.forEach((k) => tags.add(k));
    }
    const items = active
        ? base
              .filter(
                  (p) =>
                      (!folder || p.folder === folder || p.folder?.startsWith(folder + '/')) &&
                      (!tag || p.tags?.includes(tag)) &&
                      (!date || p.updated >= new Date(date + 'T00:00:00').getTime()) &&
                      (!kind || kind === (p.design.template ? 'Templates' : 'Design')),
              )
              .sort((a, b) =>
                  order === 'Name'
                      ? a.design.name.localeCompare(b.design.name)
                      : order === 'Created'
                        ? (b.created ?? b.updated) - (a.created ?? a.updated)
                        : b.updated - a.updated,
              )
        : base;
    const visible = order === 'Recent' && active ? items.slice(0, 10) : items;
    const selected = visible.filter((p) => ids.includes(p.id));
    async function bulk(action: string) {
        if (!selected.length) return;
        let value = '';
        if (action === 'Move' || action === 'Tags') {
            const raw = prompt(
                t(action === 'Move' ? 'Folder path (A/B) or blank for root' : 'Comma-separated tags or blank to clear'),
                action === 'Move' ? selected[0].folder : selected[0].tags?.join(', '),
            );
            if (raw === null) return;
            value = raw.trim();
        }
        const location = value
            .split('/')
            .map((k) => k.trim())
            .filter(Boolean)
            .join('/');
        const nextTags = [
            ...new Set(
                value
                    .split(',')
                    .map((k) => k.trim())
                    .filter(Boolean),
            ),
        ];
        if (
            (action === 'Move' && location.length > 512) ||
            (action === 'Tags' && (nextTags.length > 50 || nextTags.some((k) => k.length > 80)))
        ) {
            alert(t('Invalid value'));
            return;
        }
        if (action === 'Trash' && !confirm(t('Trash') + ' · ' + selected.length + '?')) return;
        wait(true);
        try {
            if (action === 'Export') {
                await (
                    await import('./archive')
                ).backup(
                    undefined,
                    selected.map((p) => p.id),
                );
                return;
            }
            const db = await database();
            try {
                const tx = db.transaction('projects', 'readwrite');
                try {
                    const now = Date.now();
                    for (const p of selected) {
                        const current = await tx.store.get(p.id);
                        if (!current || current.revision !== p.revision || current.deleted) throw new Conflict();
                        const next = {
                            ...current,
                            revision: current.revision + 1,
                            created: current.created ?? current.updated,
                            updated: now,
                        };
                        if (action === 'Move') next.folder = location || undefined;
                        if (action === 'Tags') next.tags = nextTags;
                        if (action === 'Trash') next.deleted = now;
                        if (action === 'Duplicate')
                            await tx.store.add({
                                ...next,
                                id: crypto.randomUUID(),
                                revision: 1,
                                created: now,
                                design: { ...next.design, name: next.design.name.slice(0, 115) + ' copy' },
                            });
                        else await tx.store.put(next);
                    }
                    await tx.done;
                    changed();
                } catch (err) {
                    try {
                        tx.abort();
                    } catch {
                        /* Already aborted */
                    }
                    await tx.done.catch(() => {});
                    throw err;
                }
            } finally {
                db.close();
            }
            mark([]);
            await refresh();
        } catch (err) {
            alert(t(failure(err)));
        } finally {
            wait(false);
        }
    }
    const options = (values: Set<string>) => ({
        '': 'All',
        ...Object.fromEntries([...values].sort().map((v) => [v, v])),
    });
    const controls = (
        <section className="organize">
            <button
                className={active ? 'active' : ''}
                onClick={() => {
                    open(!active);
                    mark([]);
                }}
            >
                {t('Organize')}
            </button>
            {active && (
                <fieldset disabled={busy}>
                    <div className="wrap">
                        <Choice title="Folder" options={options(folders)} value={folder} set={path} />
                        <Choice title="Tag" options={options(tags)} value={tag} set={filter} />
                        <Choice
                            title="Type"
                            options={{ '': 'All', Design: 'Design', Templates: 'Templates' }}
                            value={kind}
                            set={type}
                        />
                        <Choice
                            title="Sort"
                            options={{ Modified: 'Modified', Created: 'Created', Name: 'Name', Recent: 'Recent' }}
                            value={order}
                            set={sort}
                        />
                        <label>
                            {t('Modified since')}
                            <input type="date" value={date} onChange={(ev) => since(ev.target.value)} />
                        </label>
                    </div>
                    <div className="wrap">
                        <button onClick={() => mark(visible.map((p) => p.id))}>{t('Select all')}</button>
                        <button onClick={() => mark([])}>
                            {t('Clear')} · {selected.length}
                        </button>
                        {['Move', 'Tags', 'Duplicate', 'Export', 'Trash'].map((a) => (
                            <button key={a} disabled={!selected.length} onClick={() => void bulk(a)}>
                                {t(a)}
                            </button>
                        ))}
                    </div>
                </fieldset>
            )}
        </section>
    );
    function meta(p: Project) {
        return (
            <>
                {active && (
                    <label className="select-project">
                        <input
                            type="checkbox"
                            checked={ids.includes(p.id)}
                            onChange={(ev) => mark(ev.target.checked ? [...ids, p.id] : ids.filter((k) => k !== p.id))}
                        />
                        {t('Select')}
                    </label>
                )}
                {(p.folder || !!p.tags?.length) && (
                    <small className="project-meta">
                        <span>{p.folder}</span> {p.tags?.map((k) => '#' + k).join(' ')}
                    </small>
                )}
            </>
        );
    }
    return { items: visible, controls, meta };
}
